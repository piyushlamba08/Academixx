const QuizEngine = {
    state: {
        questions: [],
        currentIndex: 0,
        timerInterval: null,
        durationSeconds: 0,
        timeRemaining: 0,
        timerMode: 'countdown',
        negativeMarking: false,
        testMeta: null,
        savedTest: null
    },

    els: {
        quizScreen: document.getElementById('quiz-screen'),
        resultScreen: document.getElementById('result-screen'),
        setupScreens: [document.getElementById('setup-screen'), document.getElementById('pdf-screen'), document.getElementById('home-screen')],

        timerText: document.getElementById('timer-text'),
        questionNumberBadge: document.getElementById('question-number-badge'),
        questionText: document.getElementById('question-text'),
        optionsContainer: document.getElementById('options-container'),
        manualInputContainer: document.getElementById('manual-input-container'),
        manualAnswerInput: document.getElementById('manual-answer-input'),

        backBtn: document.getElementById('back-btn'),
        nextBtn: document.getElementById('next-btn'),
        markReviewBtn: document.getElementById('mark-review-btn'),
        submitTestBtn: document.getElementById('submit-test-btn'),

        exitQuizBtn: document.getElementById('exit-quiz-btn'),
        exitModal: document.getElementById('exit-modal'),
        confirmNoBtn: document.getElementById('confirm-no-btn'),
        confirmYesBtn: document.getElementById('confirm-yes-btn'),

        questionPaletteGrid: document.getElementById('question-palette-grid'),
        questionRibbon: document.getElementById('exam-question-ribbon'),
        questionCountBadge: document.getElementById('question-count-badge'),
        translateQuestionBtn: document.getElementById('translate-question-btn'),
        translateBtnLabel: document.getElementById('translate-btn-label'),

        scoreText: document.getElementById('score-text'),
        reviewTableBody: document.getElementById('review-table-body'),
        reviewMobileAccordion: document.getElementById('review-mobile-accordion'),
        restartBtn: document.getElementById('restart-btn'),
        reviewAnswersBtn: document.getElementById('review-answers-btn'),
        reviewSection: document.getElementById('review-section')
    },

    init() {
        this.els.nextBtn.addEventListener('click', () => this.handleNext());
        this.els.backBtn.addEventListener('click', () => this.handleBack());
        if (this.els.markReviewBtn) {
            this.els.markReviewBtn.addEventListener('click', () => this.handleMarkReview());
        }
        if (this.els.submitTestBtn) {
            this.els.submitTestBtn.addEventListener('click', () => this.submitQuiz());
        }
        if (this.els.translateQuestionBtn) {
            this.els.translateQuestionBtn.addEventListener('click', () => this.translateCurrentQuestion());
        }

        if (this.els.manualAnswerInput) {
            this.els.manualAnswerInput.addEventListener('input', (e) => {
                const q = this.state.questions[this.state.currentIndex];
                q.userAnswer = e.target.value.trim();
                this.renderPalette();
                this.renderQuestionRibbon();
            });
        }

        // ── Enter Key: auto-advance to next question (or submit on last) ──
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter') return;
            // Only fire when quiz screen is active
            if (!this.els.quizScreen.classList.contains('active')) return;
            // Don't intercept Enter inside the exit-confirmation modal
            if (this.els.exitModal.classList.contains('active')) return;
            // Prevent double-fire if focus is on a button
            if (e.target.tagName === 'BUTTON') return;

            e.preventDefault();
            const isLast = this.state.currentIndex === this.state.questions.length - 1;
            if (isLast) {
                this.submitQuiz();
            } else {
                this.handleNext();
            }
        });

        if (this.els.restartBtn) {
            this.els.restartBtn.addEventListener('click', () => this.handleRestart());
        }

        // ── Quiz Screen Theme Toggle ──
        const quizThemeToggle = document.getElementById('quiz-theme-toggle');
        if (quizThemeToggle) {
            quizThemeToggle.addEventListener('click', () => {
                document.body.classList.toggle('dark-theme');
                const isDark = document.body.classList.contains('dark-theme');
                localStorage.setItem('theme', isDark ? 'dark' : 'light');
                const themeBtn = document.getElementById('theme-toggle');
                if (themeBtn) themeBtn.innerHTML = isDark ? '<i class="ph-fill ph-sun"></i>' : '<i class="ph-fill ph-moon"></i>';
                quizThemeToggle.innerHTML = isDark ? '<i class="ph-fill ph-sun"></i>' : '<i class="ph-fill ph-moon"></i>';
            });
        }

        // ── Question Palette Sidebar Collapse Toggle (Desktop) ──
        const toggleSidebarBtn = document.getElementById('toggle-palette-sidebar-btn');
        if (toggleSidebarBtn) {
            toggleSidebarBtn.addEventListener('click', () => {
                const quizScreen = document.getElementById('quiz-screen');
                if (quizScreen) {
                    quizScreen.classList.toggle('palette-collapsed');
                    const isCollapsed = quizScreen.classList.contains('palette-collapsed');
                    toggleSidebarBtn.innerHTML = isCollapsed ? '<i class="ph-bold ph-caret-left"></i>' : '<i class="ph-bold ph-caret-right"></i>';
                }
            });
        }

        // ── Mobile Palette Drawer Handlers ──
        const mobilePaletteBtn = document.getElementById('mobile-palette-toggle-btn');
        const paletteBackdrop = document.getElementById('exam-palette-backdrop');
        const openMobilePalette = () => {
            const quizScreen = document.getElementById('quiz-screen');
            if (quizScreen) {
                this.renderPalette();
                quizScreen.classList.add('mobile-palette-open');
            }
        };
        const closeMobilePalette = () => {
            const quizScreen = document.getElementById('quiz-screen');
            if (quizScreen) {
                quizScreen.classList.remove('mobile-palette-open');
            }
        };
        if (mobilePaletteBtn) mobilePaletteBtn.addEventListener('click', openMobilePalette);
        if (paletteBackdrop) paletteBackdrop.addEventListener('click', closeMobilePalette);

        // ── Palette Grid Modal / Sheet Handlers (Fallback) ──
        const openPaletteBtn = document.getElementById('open-palette-btn');
        const ribbonPaletteBtn = document.getElementById('ribbon-palette-btn');
        const closePaletteBtn = document.getElementById('close-palette-btn');
        const paletteModalOverlay = document.getElementById('palette-modal-overlay');

        const openPalette = () => {
            if (paletteModalOverlay) {
                this.renderPalette();
                paletteModalOverlay.classList.add('active');
            } else {
                openMobilePalette();
            }
        };

        const closePalette = () => {
            if (paletteModalOverlay) {
                paletteModalOverlay.classList.remove('active');
            }
            closeMobilePalette();
        };

        if (openPaletteBtn) openPaletteBtn.addEventListener('click', openPalette);
        if (ribbonPaletteBtn) ribbonPaletteBtn.addEventListener('click', openPalette);
        if (closePaletteBtn) closePaletteBtn.addEventListener('click', closePalette);
        if (paletteModalOverlay) {
            paletteModalOverlay.addEventListener('click', (e) => {
                if (e.target === paletteModalOverlay) closePalette();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (paletteModalOverlay && paletteModalOverlay.classList.contains('active')) closePalette();
                closeMobilePalette();
            }
        });

        if (this.els.exitQuizBtn) {
            this.els.exitQuizBtn.addEventListener('click', () => {
                this.els.exitModal.classList.add('active');
                if (this.state.timerInterval) clearInterval(this.state.timerInterval);
            });
        }
        if (this.els.confirmNoBtn) {
            this.els.confirmNoBtn.addEventListener('click', () => {
                this.els.exitModal.classList.remove('active');
                this.startTimer();
            });
        }
        if (this.els.confirmYesBtn) {
            this.els.confirmYesBtn.addEventListener('click', () => {
                this.els.exitModal.classList.remove('active');
                if (this.state.timerInterval) clearInterval(this.state.timerInterval);
                this.showScreen(document.getElementById('home-screen'));
            });
        }

        if (this.els.reviewAnswersBtn) {
            this.els.reviewAnswersBtn.addEventListener('click', () => {
                if (this.els.reviewSection) {
                    if (this.els.reviewSection.style.display === 'none') {
                        this.els.reviewSection.style.display = 'block';
                    } else {
                        this.els.reviewSection.style.display = 'none';
                    }
                }
            });
        }
    },

    startQuiz(questions, durationMinutes, testMeta = null) {
        this.state.isSubmitting = false;
        this.state.questions = questions.map(q => ({
            ...q,
            status: 'not_visited',
            timeSpentSeconds: 0,
            shownAt: null,
            _isHindi: false,
            _hindiTranslation: null
        }));

        this.state.currentIndex = 0;
        this.state.questions[0].status = 'not_answered';

        this.state.durationSeconds = durationMinutes * 60;
        this.state.testMeta = testMeta;
        this.state.savedTest = null;

        if (this.state.timerMode === 'stopwatch') {
            this.state.timeRemaining = 0;
        } else {
            this.state.timeRemaining = this.state.durationSeconds;
        }

        if (this.els.nextBtn) this.els.nextBtn.disabled = false;
        if (this.els.submitTestBtn) this.els.submitTestBtn.disabled = false;
        if (this.els.backBtn) this.els.backBtn.disabled = false;

        // Sync theme toggle and subject badges
        const quizThemeToggle = document.getElementById('quiz-theme-toggle');
        if (quizThemeToggle) {
            const isDark = document.body.classList.contains('dark-theme');
            quizThemeToggle.innerHTML = isDark ? '<i class="ph-fill ph-sun"></i>' : '<i class="ph-fill ph-moon"></i>';
        }
        const subjectTag = document.getElementById('exam-subject-tag');
        const paletteSecTitle = document.getElementById('palette-section-title');
        const topicName = testMeta?.topic || testMeta?.sourceName || 'General Aptitude';
        if (subjectTag) subjectTag.textContent = topicName;
        if (paletteSecTitle) paletteSecTitle.textContent = topicName;

        this.showScreen(this.els.quizScreen);
        this.startTimer();
        this.renderQuestion();
    },

    showScreen(screenElement, pushHistory = true) {
        if (!screenElement) return;
        const allScreens = document.querySelectorAll('.screen');
        allScreens.forEach(s => s.classList.remove('active'));
        screenElement.classList.add('active');
        if (screenElement.id === 'home-screen') {
            if (typeof refreshHomeStats === 'function') refreshHomeStats();
            if (typeof playWelcomeTypewriter === 'function') playWelcomeTypewriter();
        }

        window.scrollTo({ top: 0, behavior: 'instant' });

        if (pushHistory && typeof history !== 'undefined' && history.pushState) {
            const screenToHash = {
                'home-screen': '#home',
                'dashboard-screen': '#analytics',
                'notebook-screen': '#notebook',
                'calc-analytics-screen': '#calc-speed',
                'syllabus-screen': '#syllabus',
                'daily-planner-screen': '#planner',
                'setup-screen': '#setup',
                'pdf-screen': '#pdf-mock',
                'doc-shuffle-screen': '#doc-shuffle',
                'quiz-screen': '#quiz',
                'result-screen': '#result'
            };
            const targetHash = screenToHash[screenElement.id] || ('#' + screenElement.id);
            if (window.location.hash !== targetHash) {
                history.pushState({ screenId: screenElement.id }, '', targetHash);
            }
        }
    },

    startTimer() {
        this.updateTimerDisplay();
        if (this.state.timerInterval) clearInterval(this.state.timerInterval);

        this.state.timerInterval = setInterval(() => {
            if (this.state.timerMode === 'stopwatch') {
                this.state.timeRemaining++;
                this.updateTimerDisplay();
            } else {
                this.state.timeRemaining--;
                this.updateTimerDisplay();

                if (this.state.timeRemaining <= 0) {
                    clearInterval(this.state.timerInterval);
                    this.submitQuiz();
                }
            }
        }, 1000);
    },

    updateTimerDisplay() {
        const m = Math.floor(this.state.timeRemaining / 60);
        const s = this.state.timeRemaining % 60;
        const formatted = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;

        this.els.timerText.textContent = formatted;

        const paletteSecTimer = document.getElementById('palette-section-timer');
        if (paletteSecTimer) paletteSecTimer.textContent = formatted;

        this.els.timerText.classList.remove('warning', 'danger');
        if (this.state.timerMode === 'countdown') {
            if (this.state.timeRemaining <= 60 && this.state.timeRemaining > 10) {
                this.els.timerText.classList.add('warning');
            } else if (this.state.timeRemaining <= 10) {
                this.els.timerText.classList.add('danger');
            }
        }
    },

    leaveCurrentQuestion(newStatus = null) {
        const q = this.state.questions[this.state.currentIndex];
        this.captureQuestionTime(q);
        if (newStatus) {
            q.status = newStatus;
        } else {
            if (q.userAnswer) {
                if (q.status !== 'marked' && q.status !== 'answered_marked') {
                    q.status = 'answered';
                } else if (q.status === 'marked') {
                    q.status = 'answered_marked';
                }
            } else {
                if (q.status !== 'marked' && q.status !== 'answered_marked') {
                    q.status = 'not_answered';
                }
            }
        }
    },

    visitQuestion(index) {
        this.leaveCurrentQuestion();
        this.state.currentIndex = index;
        const newQ = this.state.questions[this.state.currentIndex];
        if (newQ.status === 'not_visited') {
            newQ.status = 'not_answered';
        }
        this.renderQuestion();
    },

    handleNext() {
        if (this.state.currentIndex < this.state.questions.length - 1) {
            this.visitQuestion(this.state.currentIndex + 1);
        }
    },

    handleBack() {
        if (this.state.currentIndex > 0) {
            this.visitQuestion(this.state.currentIndex - 1);
        }
    },

    handleMarkReview() {
        const q = this.state.questions[this.state.currentIndex];
        const newStatus = q.userAnswer ? 'answered_marked' : 'marked';
        this.leaveCurrentQuestion(newStatus);

        if (this.state.currentIndex < this.state.questions.length - 1) {
            this.state.currentIndex++;
            const newQ = this.state.questions[this.state.currentIndex];
            if (newQ.status === 'not_visited') {
                newQ.status = 'not_answered';
            }
            this.renderQuestion();
        } else {
            this.renderPalette();
        }
    },

    renderQuestion() {
        const total = this.state.questions.length;
        const current = this.state.currentIndex + 1;
        const q = this.state.questions[this.state.currentIndex];
        q.shownAt = Date.now();

        if (this.els.questionNumberBadge) {
            this.els.questionNumberBadge.textContent = `Question No. ${current}`;
        }

        const displayQuestion = (q._isHindi && q._hindiTranslation?.question) ? q._hindiTranslation.question : q.question;
        this.els.questionText.innerHTML = this.formatMathText(displayQuestion);

        this.updateTranslateButton(q);

        if (q.inputMode === 'manual') {
            this.els.optionsContainer.style.display = 'none';
            this.els.manualInputContainer.style.display = 'block';
            this.els.manualAnswerInput.value = q.userAnswer || '';
            setTimeout(() => this.els.manualAnswerInput.focus(), 50);
        } else {
            this.els.manualInputContainer.style.display = 'none';
            this.els.optionsContainer.style.display = 'flex';
            this.els.optionsContainer.innerHTML = '';

            q.options = q.options || [];
            const displayOptions = (q._isHindi && q._hindiTranslation?.options) ? q._hindiTranslation.options : q.options;

            displayOptions.forEach((dispOpt, idx) => {
                const btn = document.createElement('button');
                btn.className = 'option-btn';
                const originalOpt = q.options[idx];
                if (q.userAnswer === originalOpt) {
                    btn.classList.add('selected');
                }
                const optLetter = String.fromCharCode(65 + idx);
                btn.innerHTML = `<span class="opt-letter">${optLetter}</span><div class="opt-content">${this.formatMathText(dispOpt)}</div>`;
                btn.onclick = (e) => this.selectOption(originalOpt, e);
                this.els.optionsContainer.appendChild(btn);
            });
        }

        this.els.backBtn.disabled = this.state.currentIndex === 0;

        if (this.state.currentIndex === total - 1) {
            this.els.nextBtn.style.display = 'none';
            if (this.els.submitTestBtn) this.els.submitTestBtn.style.display = 'block';
        } else {
            this.els.nextBtn.style.display = 'block';
            if (this.els.submitTestBtn) this.els.submitTestBtn.style.display = 'none';
        }

        this.renderPalette();
        this.renderQuestionRibbon();
    },

    renderQuestionRibbon() {
        if (!this.els.questionRibbon) return;
        const total = this.state.questions.length;
        const currentIdx = this.state.currentIndex;

        if (this.els.questionCountBadge) {
            this.els.questionCountBadge.textContent = `${currentIdx + 1} of ${total}`;
        }

        this.els.questionRibbon.innerHTML = '';

        // Calculate window: previous 2, current, next 2
        const start = Math.max(0, currentIdx - 2);
        const end = Math.min(total - 1, currentIdx + 2);

        // Previous jump indicator if not at start
        if (start > 0) {
            const firstPill = document.createElement('button');
            firstPill.type = 'button';
            firstPill.className = 'ribbon-pill ribbon-jump';
            firstPill.title = 'Go to Question 1';
            firstPill.innerHTML = '<i class="ph-bold ph-caret-double-left"></i> 1';
            firstPill.onclick = () => this.visitQuestion(0);
            this.els.questionRibbon.appendChild(firstPill);

            if (start > 1) {
                const ellipsis = document.createElement('span');
                ellipsis.className = 'ribbon-ellipsis';
                ellipsis.textContent = '···';
                this.els.questionRibbon.appendChild(ellipsis);
            }
        }

        for (let i = start; i <= end; i++) {
            const q = this.state.questions[i];
            let status = q.status;
            if (i === currentIdx) {
                if (q.userAnswer) {
                    if (q.status !== 'marked' && q.status !== 'answered_marked') status = 'answered';
                    else if (q.status === 'marked') status = 'answered_marked';
                } else {
                    if (q.status !== 'marked' && q.status !== 'answered_marked') status = 'not_answered';
                }
            }

            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = `ribbon-pill ${status.replace('_', '-')}`;
            if (i === currentIdx) {
                pill.classList.add('current');
            }

            pill.innerHTML = `<span class="pill-q-num">Q${i + 1}</span>`;
            pill.onclick = () => {
                if (i !== currentIdx) {
                    this.visitQuestion(i);
                }
            };

            this.els.questionRibbon.appendChild(pill);
        }

        // Next jump indicator if not at end
        if (end < total - 1) {
            if (end < total - 2) {
                const ellipsis = document.createElement('span');
                ellipsis.className = 'ribbon-ellipsis';
                ellipsis.textContent = '···';
                this.els.questionRibbon.appendChild(ellipsis);
            }

            const lastPill = document.createElement('button');
            lastPill.type = 'button';
            lastPill.className = 'ribbon-pill ribbon-jump';
            lastPill.title = `Go to Question ${total}`;
            lastPill.innerHTML = `${total} <i class="ph-bold ph-caret-double-right"></i>`;
            lastPill.onclick = () => this.visitQuestion(total - 1);
            this.els.questionRibbon.appendChild(lastPill);
        }
    },

    selectOption(selectedOpt, event) {
        const q = this.state.questions[this.state.currentIndex];
        q.userAnswer = selectedOpt;

        const btns = this.els.optionsContainer.querySelectorAll('.option-btn');
        btns.forEach(btn => {
            btn.classList.remove('selected');
        });

        event.currentTarget.classList.add('selected');

        this.renderPalette();
        this.renderQuestionRibbon();
    },

    renderPalette() {
        if (!this.els.questionPaletteGrid) return;

        this.els.questionPaletteGrid.innerHTML = '';

        let counts = {
            answered: 0,
            not_answered: 0,
            not_visited: 0,
            marked: 0,
            answered_marked: 0
        };

        this.state.questions.forEach((q, idx) => {
            let displayStatus = q.status;
            if (idx === this.state.currentIndex) {
                if (q.userAnswer) {
                    if (q.status !== 'marked' && q.status !== 'answered_marked') displayStatus = 'answered';
                    else if (q.status === 'marked') displayStatus = 'answered_marked';
                } else {
                    if (q.status !== 'marked' && q.status !== 'answered_marked') displayStatus = 'not_answered';
                }
            }

            counts[displayStatus] = (counts[displayStatus] || 0) + 1;

            const btn = document.createElement('div');
            btn.className = `palette-btn ${displayStatus.replace('_', '-')}`;
            if (idx === this.state.currentIndex) {
                btn.classList.add('current');
            }
            btn.textContent = idx + 1;
            btn.onclick = () => {
                if (idx !== this.state.currentIndex) {
                    this.visitQuestion(idx);
                }
                const overlay = document.getElementById('palette-modal-overlay');
                if (overlay) overlay.classList.remove('active');
                const quizScreen = document.getElementById('quiz-screen');
                if (quizScreen) quizScreen.classList.remove('mobile-palette-open');
            };
            this.els.questionPaletteGrid.appendChild(btn);
        });

        // Update Modern Platform Shape Count Badges
        const countAns = document.getElementById('leg-count-answered');
        if (countAns) countAns.textContent = counts.answered;
        const countNotAns = document.getElementById('leg-count-not-answered');
        if (countNotAns) countNotAns.textContent = counts.not_answered;
        const countMarked = document.getElementById('leg-count-marked');
        if (countMarked) countMarked.textContent = counts.marked + counts.answered_marked;
        const countNotVis = document.getElementById('leg-count-not-visited');
        if (countNotVis) countNotVis.textContent = counts.not_visited;

        const legAns = document.getElementById('leg-ans');
        if (legAns) legAns.textContent = `Answered (${counts.answered})`;
        const legNotAns = document.getElementById('leg-not-ans');
        if (legNotAns) legNotAns.textContent = `Not Answered (${counts.not_answered})`;
        const legNotVis = document.getElementById('leg-not-vis');
        if (legNotVis) legNotVis.textContent = `Not Visited (${counts.not_visited})`;
        const legMarked = document.getElementById('leg-marked');
        if (legMarked) legMarked.textContent = `Marked (${counts.marked})`;
        const legAnsMark = document.getElementById('leg-ans-mark');
        if (legAnsMark) legAnsMark.textContent = `Answered & Marked (${counts.answered_marked})`;
    },

    async submitQuiz() {
        if (this.state.isSubmitting) return;
        this.state.isSubmitting = true;

        // Turant disable karo — double click prevent
        if (this.els.submitTestBtn) this.els.submitTestBtn.disabled = true;
        if (this.els.nextBtn) this.els.nextBtn.disabled = true;
        if (this.els.backBtn) this.els.backBtn.disabled = true;

        if (this.state.timerInterval) clearInterval(this.state.timerInterval);
        this.captureQuestionTime(this.state.questions[this.state.currentIndex]);

        let score = 0;
        let correctCount = 0;
        let wrongCount = 0;
        let skippedCount = 0;
        let scoredTotal = 0;
        const total = this.state.questions.length;

        if (this.els.reviewTableBody) this.els.reviewTableBody.innerHTML = '';
        if (this.els.reviewMobileAccordion) this.els.reviewMobileAccordion.innerHTML = '';
        if (this.els.reviewSection) this.els.reviewSection.style.display = 'none';

        let currentStreak = 0;
        let bestStreakThisTest = 0;

        this.state.questions.forEach((q, idx) => {
            // Doc Shuffle Drill can produce questions with no detected answer key.
            // Per spec, such questions are shown but never scored — no correct/wrong/streak impact.
            const hasAnswerKey = q.correctAnswer !== undefined && q.correctAnswer !== null && String(q.correctAnswer).trim() !== '';
            q.isScored = hasAnswerKey;

            let isCorrect = false;

            if (hasAnswerKey) {
                scoredTotal++;
                isCorrect = this.answersMatch(q.userAnswer, q.correctAnswer);
                q.isCorrect = isCorrect;

                if (isCorrect) {
                    score += 1;
                    correctCount++;
                    currentStreak += 1;
                    bestStreakThisTest = Math.max(bestStreakThisTest, currentStreak);
                } else {
                    currentStreak = 0;
                    if (q.userAnswer) {
                        wrongCount++;
                        if (this.state.negativeMarking) score -= 0.25;
                    } else {
                        skippedCount++;
                    }
                }
            } else {
                q.isCorrect = false;
            }

            if (this.els.reviewTableBody) this.appendReviewRow(q, idx + 1);
        });

        const allTimeBestStreak = await ProgressStore.updateBestStreak(bestStreakThisTest);

        let timeUsed;
        if (this.state.timerMode === 'stopwatch') {
            timeUsed = this.state.timeRemaining;
        } else {
            timeUsed = this.state.durationSeconds - this.state.timeRemaining;
        }

        const m = Math.floor(timeUsed / 60);
        const s = timeUsed % 60;
        let timeString = `${m < 10 ? '0' + m : m}:${s < 10 ? '0' + s : s}`;

        // Populate new result UI
        if (this.els.scoreText) {
            this.els.scoreText.textContent = `${Math.max(0, score)} / ${total}`;
        }

        const statCorrect = document.getElementById('stat-correct');
        const statWrong = document.getElementById('stat-wrong');
        const statAccuracy = document.getElementById('stat-accuracy');
        const statTime = document.getElementById('stat-time');
        const statSkipped = document.getElementById('stat-skipped');

        if (statCorrect) statCorrect.textContent = correctCount;
        if (statWrong) statWrong.textContent = wrongCount;
        if (statSkipped) statSkipped.textContent = skippedCount;
        if (statTime) statTime.textContent = timeString;

        const attemptedCount = correctCount + wrongCount;
        const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
        if (statAccuracy) statAccuracy.textContent = `${accuracy}%`;

        const statStreak = document.getElementById('stat-streak');
        const statBestStreak = document.getElementById('stat-best-streak');
        if (statStreak) statStreak.textContent = bestStreakThisTest;
        if (statBestStreak) statBestStreak.textContent = allTimeBestStreak;

        // Update progress bar
        const barCorrect = document.getElementById('bar-correct');
        const barWrong = document.getElementById('bar-wrong');
        const barSkipped = document.getElementById('bar-skipped');

        if (barCorrect && barWrong && barSkipped) {
            // small delay to allow transition to run
            setTimeout(() => {
                barCorrect.style.width = `${(correctCount / total) * 100}%`;
                barWrong.style.width = `${(wrongCount / total) * 100}%`;
                barSkipped.style.width = `${(skippedCount / total) * 100}%`;
            }, 100);
        }

        if (this.state.testMeta?.trackProgress) {
            const scoredQuestions = this.state.questions.filter(q => q.isScored !== false);
            const totalCount = scoredQuestions.length || total;
            // await nahi — background mein save hoga, UI block nahi hogi
            ProgressStore.saveTest({
                topic: this.state.testMeta.topic,
                sourceName: this.state.testMeta.sourceName,
                durationSeconds: Math.max(0, timeUsed),
                score, correctCount, wrongCount, skippedCount,
                total: totalCount,
                questions: scoredQuestions
            }).then(saved => { this.state.savedTest = saved; }).catch(() => { });
        }

        this.showScreen(this.els.resultScreen);
    },

    captureQuestionTime(q) {
        if (!q?.shownAt) return;
        q.timeSpentSeconds += Math.max(0, Math.round((Date.now() - q.shownAt) / 1000));
        q.shownAt = null;
    },

    answersMatch(userAnswer, correctAnswer) {
        const normalise = (value) => String(value ?? '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/^\s*(?:option\s*)?[\(\[]?[a-d][\)\].:-]\s*/i, '')
            .replace(/\s+/g, ' ')
            .trim()
            .toLowerCase();
        const user = normalise(userAnswer);
        const correct = normalise(correctAnswer);
        if (!user || !correct) return false;
        if (user === correct) return true;

        // Normalize common unit abbreviations, currency symbols, commas, and punctuation spacing
        const looseNormalise = (value) => value
            .replace(/(\d),(?=\d{3}\b)/g, '$1')
            .replace(/(\d)\s*%/g, '$1')
            .replace(/[₹$€]\s*/g, '')
            .replace(/\b(?:rs\.?|rupees|inr)\b/g, '')
            .replace(/\byears?\b|\byrs?\b/g, 'years')
            .replace(/\bmonths?\b|\bmos?\b/g, 'months')
            .replace(/\bdays?\b/g, 'days')
            .replace(/\bhours?\b|\bhrs?\b/g, 'hours')
            .replace(/\bminutes?\b|\bmins?\b/g, 'minutes')
            .replace(/\bseconds?\b|\bsecs?\b/g, 'seconds')
            .replace(/\bkmph\b|\bkm\/h\b/g, 'km/h')
            .replace(/\bmps\b|\bm\/s\b/g, 'm/s')
            .replace(/\s*([:=,/])\s*/g, '$1')
            .replace(/\.+$/, '')
            .replace(/\s+/g, ' ')
            .trim();

        const userLoose = looseNormalise(user);
        const correctLoose = looseNormalise(correct);
        if (userLoose === correctLoose) return true;

        // Single-number check (handles "700", "700.00", "700%", "₹700")
        const numericValue = (value) => {
            if (!/^[₹$€]?\s*-?[\d,]+(?:\.\d+)?\s*%?$/.test(value)) return null;
            const number = Number(value.replace(/[^0-9.-]/g, ''));
            return Number.isFinite(number) ? number : null;
        };
        const userNumber = numericValue(user);
        const correctNumber = numericValue(correct);
        if (userNumber !== null && correctNumber !== null && Math.abs(userNumber - correctNumber) < 0.000001) {
            return true;
        }

        // Pure-number vs Number+Unit check (e.g. "27" vs "27 years", "12.5" vs "12.5 km/h")
        // Only triggers when at least one side has NO alphabetic unit words, preventing false positives like "27 years" == "27 months".
        const hasLetters = (s) => /[a-z]/i.test(s);
        const extractNumbers = (s) => (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
        if (!hasLetters(userLoose) || !hasLetters(correctLoose)) {
            const uNums = extractNumbers(userLoose);
            const cNums = extractNumbers(correctLoose);
            if (uNums.length > 0 && uNums.length === cNums.length &&
                uNums.every((n, i) => Math.abs(n - cNums[i]) < 0.000001)) {
                return true;
            }
        }

        return false;
    },

    getEstimatedTargetTime(questionStr) {
        if (!questionStr) return 15;
        const q = questionStr.toLowerCase();
        if (q.includes('^2') || q.includes('square') || q.includes('cube') || q.includes('root') || q.includes('table')) {
            return 8;
        }
        if (q.includes('+') || q.includes('-')) {
            return 12;
        }
        if (q.includes('*') || q.includes('×') || q.includes('/') || q.includes('÷')) {
            return 18;
        }
        const words = questionStr.split(/\s+/).length;
        return Math.max(15, Math.min(60, Math.round(words / 2.5) + 15));
    },

    appendReviewRow(q, number) {
        const tr = document.createElement('tr');
        const isScored = q.isScored !== false;
        const result = !isScored ? 'Not Scored' : (q.isCorrect ? 'Correct' : (q.userAnswer ? 'Wrong' : 'Skipped'));
        const resultClass = !isScored ? 'skipped-answer' : (q.isCorrect ? 'correct-answer' : (q.userAnswer ? 'wrong-answer' : 'skipped-answer'));
        const spent = q.timeSpentSeconds || 0;
        const time = `${Math.floor(spent / 60)}m ${spent % 60}s`;

        const correctAnswerDisplay = isScored ? this.formatMathText(q.correctAnswer) : '—';
        const selectedAnswerDisplay = q.userAnswer ? this.formatMathText(q.userAnswer) : '<span class="skipped-answer">—</span>';

        const mistakeKey = `${(q.question || '').trim()}|${(q.correctAnswer || '').trim()}`.toLowerCase();
        const currentTags = (typeof ProgressStore !== 'undefined' && ProgressStore.getMistakeTags) ? ProgressStore.getMistakeTags() : {};
        const currentTag = currentTags[mistakeKey] || '';

        const showTag = (result === 'Wrong' || result === 'Skipped');
        const tagCellHtml = showTag ? `
            <select class="review-tag-select ${currentTag ? 'tagged-' + currentTag : ''}" 
                    data-key="${encodeURIComponent(mistakeKey)}"
                    title="Tag your mistake type"
                    onchange="QuizEngine.setMistakeTagFromReview(this, '${encodeURIComponent(mistakeKey)}')">
                <option value="" ${!currentTag ? 'selected' : ''}>🏷️ Tag Error...</option>
                <option value="reading" ${currentTag === 'reading' ? 'selected' : ''}>📖 Reading</option>
                <option value="calc" ${currentTag === 'calc' ? 'selected' : ''}>✍️ Calc Slip</option>
                <option value="concept" ${currentTag === 'concept' ? 'selected' : ''}>🧠 Concept</option>
                <option value="trap" ${currentTag === 'trap' ? 'selected' : ''}>🪤 Trap</option>
                <option value="panic" ${currentTag === 'panic' ? 'selected' : ''}>⏱️ Panic</option>
            </select>` : '<span class="tag-not-applicable">—</span>';

        const cells = [
            `Q${number}: ${this.formatMathText(q.question)}`,
            `<span class="${resultClass}">${result}</span>`,
            tagCellHtml,
            time,
            correctAnswerDisplay,
            selectedAnswerDisplay
        ];

        cells.forEach((value, index) => {
            const td = document.createElement('td');
            td.innerHTML = value;
            if (index === 1) td.className = resultClass;
            if (index === 4) td.className = 'correct-answer';
            if (index === 5) td.className = q.userAnswer ? (q.isCorrect ? 'correct-answer' : 'wrong-answer') : 'skipped-answer';
            tr.appendChild(td);
        });

        this.els.reviewTableBody.appendChild(tr);

        // Mobile Accordion Dropdown Card
        if (this.els.reviewMobileAccordion) {
            const statusType = !isScored ? 'skipped' : (q.isCorrect ? 'correct' : (q.userAnswer ? 'wrong' : 'skipped'));
            const statusLabel = !isScored ? 'Not Scored' : (q.isCorrect ? 'Correct' : (q.userAnswer ? 'Wrong' : 'Skipped'));

            const card = document.createElement('div');
            card.className = `review-acc-card status-${statusType}`;

            card.innerHTML = `
                <div class="review-acc-header" onclick="this.parentElement.classList.toggle('expanded')">
                    <div class="review-acc-header-left">
                        <span class="review-acc-num">Q${number}</span>
                        <div class="review-acc-question">${this.formatMathText(q.question)}</div>
                    </div>
                    <div class="review-acc-header-right" onclick="event.stopPropagation()">
                        <span class="review-acc-badge badge-${statusType}">${statusLabel}</span>
                        <i class="ph-bold ph-caret-down review-acc-arrow" onclick="this.closest('.review-acc-card').classList.toggle('expanded')"></i>
                    </div>
                </div>
                <div class="review-acc-body">
                    <div class="review-acc-details-grid">
                        <div class="review-acc-detail-item">
                            <span class="acc-detail-label">Selected Answer</span>
                            <span class="acc-detail-val ${q.userAnswer ? (q.isCorrect ? 'text-green' : 'text-red') : 'text-grey'}">${q.userAnswer ? this.formatMathText(q.userAnswer) : '—'}</span>
                        </div>
                        <div class="review-acc-detail-item">
                            <span class="acc-detail-label">Correct Answer</span>
                            <span class="acc-detail-val text-green">${correctAnswerDisplay}</span>
                        </div>
                        <div class="review-acc-detail-item">
                            <span class="acc-detail-label">Time Spent</span>
                            <span class="acc-detail-val">${time}</span>
                        </div>
                        ${showTag ? `
                        <div class="review-acc-detail-item review-acc-tag-item">
                            <span class="acc-detail-label">Mistake</span>
                            <div class="acc-tag-wrap">${tagCellHtml}</div>
                        </div>` : ''}
                    </div>
                </div>
            `;
            this.els.reviewMobileAccordion.appendChild(card);
        }
    },

    setMistakeTagFromReview(selectEl, encodedKey) {
        const key = decodeURIComponent(encodedKey);
        const tag = selectEl.value || null;
        if (typeof ProgressStore !== 'undefined' && ProgressStore.setMistakeTag) {
            ProgressStore.setMistakeTag(key, tag);
        }
        selectEl.className = `review-tag-select ${tag ? 'tagged-' + tag : ''}`;
        document.querySelectorAll(`.review-tag-select[data-key="${encodedKey}"]`).forEach(el => {
            if (el !== selectEl) {
                el.value = tag || '';
                el.className = `review-tag-select ${tag ? 'tagged-' + tag : ''}`;
            }
        });
    },

    stripHtmlForAi(text) {
        if (!text || typeof text !== 'string') return '';
        let t = text.replace(/<span class="copy-num">([^<]+)<\/span>\s*<span class="copy-den">([^<]+)<\/span>/gi, '$1/$2');
        t = t.replace(/<span class="num">([^<]+)<\/span>\s*<span class="den">([^<]+)<\/span>/gi, '$1/$2');
        t = t.replace(/<[^>]+>/g, ' ');
        return t.replace(/\s+/g, ' ').trim();
    },

    async showReviewTrickMobile(btn, qTextEnc, ansEnc) {
        const card = btn.closest('.review-acc-card');
        const container = card?.querySelector('.review-acc-trick-content');
        if (!card || !container) return;

        // Auto-expand card body if collapsed
        card.classList.add('expanded');

        if (container.style.display === 'block') {
            container.style.display = 'none';
            btn.classList.remove('active');
            return;
        }

        btn.classList.add('active');
        container.style.display = 'block';
        container.innerHTML = `
            <div class="ai-trick-loading">
                <div class="spinner-small"></div>
                <span>Consulting AI Coach for 10-second shortcut trick...</span>
            </div>
        `;

        try {
            const cleanQ = this.stripHtmlForAi(decodeURIComponent(qTextEnc));
            const cleanAns = this.stripHtmlForAi(decodeURIComponent(ansEnc));
            const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname.startsWith('192.168.') || window.location.hostname.startsWith('10.') || window.location.hostname.startsWith('172.') || window.location.hostname.endsWith('.local');
            const localHost = window.location.hostname || 'localhost';
            const apiUrl = isLocal ? `http://${localHost}:8000/api/ai/shortcut-trick` : 'https://mock-test-backend-crqm.onrender.com/api/ai/shortcut-trick';
            const res = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question: cleanQ,
                    correct_answer: cleanAns
                })
            });
            if (!res.ok) throw new Error('API request failed');
            const data = await res.json();
            const trickTitleClean = (data.trick_title || 'Speed Shortcut Trick').replace(/^⚡\s*/, '');
            const topperShortcutClean = (data.topper_shortcut || '').replace(/^⚡\s*/, '');
            const takeawayClean = (data.key_takeaway || '').replace(/^💡\s*/, '');
            const tradClean = (data.traditional_vs_shortcut || '').replace(/^🐢\s*/, '');

            container.innerHTML = `
                <div class="ai-trick-card">
                    <div class="ai-trick-head">
                        <div class="ai-trick-title"><i class="ph-fill ph-lightning"></i> ${trickTitleClean}</div>
                        <span class="ai-target-time-badge"><i class="ph-bold ph-timer"></i> &le; ${data.target_time_seconds || 15}s</span>
                    </div>
                    <div class="ai-trick-body">
                        <div class="ai-step-box">
                            <strong><i class="ph-fill ph-lightning"></i> Shortcut Trick</strong>
                            <p>${topperShortcutClean}</p>
                        </div>
                        ${tradClean ? `
                        <div class="ai-comparison-box">
                            <strong><i class="ph-bold ph-hourglass-high"></i> Traditional vs Shortcut</strong>
                            <p>${tradClean}</p>
                        </div>` : ''}
                        <div class="ai-takeaway-box">
                            <strong><i class="ph-fill ph-lightbulb"></i> Key Takeaway</strong>
                            <p>${takeawayClean}</p>
                        </div>
                    </div>
                </div>
            `;
        } catch (err) {
            container.innerHTML = `<div class="error-message active">Could not generate AI trick. Please try again.</div>`;
        }
    },

    async showReviewTrick(btn, qTextEnc, ansEnc) {
        const row = btn.closest('tr');
        const nextRow = row?.nextElementSibling;
        const cell = nextRow?.querySelector('.review-trick-cell');
        if (!nextRow || !cell) return;

        if (nextRow.style.display === 'table-row') {
            nextRow.style.display = 'none';
            btn.classList.remove('active');
            return;
        }

        btn.classList.add('active');
        nextRow.style.display = 'table-row';
        cell.innerHTML = `
            <div class="ai-trick-loading">
                <div class="spinner-small"></div>
                <span>Consulting AI Coach for 10-second shortcut trick...</span>
            </div>
        `;

        try {
            const cleanQ = this.stripHtmlForAi(decodeURIComponent(qTextEnc));
            const cleanAns = this.stripHtmlForAi(decodeURIComponent(ansEnc));
            const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname.startsWith('192.168.') || window.location.hostname.startsWith('10.') || window.location.hostname.startsWith('172.') || window.location.hostname.endsWith('.local');
            const localHost = window.location.hostname || 'localhost';
            const apiUrl = isLocal ? `http://${localHost}:8000/api/ai/shortcut-trick` : 'https://mock-test-backend-crqm.onrender.com/api/ai/shortcut-trick';
            const res = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question: cleanQ,
                    correct_answer: cleanAns
                })
            });
            if (!res.ok) throw new Error('API request failed');
            const data = await res.json();
            const trickTitleClean = (data.trick_title || 'Speed Shortcut Trick').replace(/^⚡\s*/, '');
            const topperShortcutClean = (data.topper_shortcut || '').replace(/^⚡\s*/, '');
            const takeawayClean = (data.key_takeaway || '').replace(/^💡\s*/, '');
            const tradClean = (data.traditional_vs_shortcut || '').replace(/^🐢\s*/, '');

            const trickHtml = `
                <div class="ai-trick-card">
                    <div class="ai-trick-head">
                        <div class="ai-trick-title"><i class="ph-fill ph-lightning"></i> ${trickTitleClean}</div>
                        <span class="ai-target-time-badge"><i class="ph-bold ph-timer"></i> &le; ${data.target_time_seconds || 15}s</span>
                    </div>
                    <div class="ai-trick-body">
                        <div class="ai-step-box">
                            <strong><i class="ph-fill ph-lightning"></i> Shortcut Trick</strong>
                            <p>${topperShortcutClean}</p>
                        </div>
                        ${tradClean ? `
                        <div class="ai-comparison-box">
                            <strong><i class="ph-bold ph-hourglass-high"></i> Traditional vs Shortcut</strong>
                            <p>${tradClean}</p>
                        </div>` : ''}
                        <div class="ai-takeaway-box">
                            <strong><i class="ph-fill ph-lightbulb"></i> Key Takeaway</strong>
                            <p>${takeawayClean}</p>
                        </div>
                    </div>
                </div>
            `;
            cell.innerHTML = trickHtml;
        } catch (err) {
            cell.innerHTML = `<div class="error-message active">Could not generate AI trick. Please try again.</div>`;
        }
    },

    showStoredResult(test) {
        if (this.els.reviewTableBody) this.els.reviewTableBody.innerHTML = '';
        if (this.els.reviewSection) this.els.reviewSection.style.display = 'block';
        this.els.scoreText.textContent = `${Math.max(0, test.score)} / ${test.total}`;
        document.getElementById('stat-correct').textContent = test.correctCount;
        document.getElementById('stat-wrong').textContent = test.wrongCount;
        document.getElementById('stat-skipped').textContent = test.skippedCount;
        const storedAttempted = (Number(test.correctCount) || 0) + (Number(test.wrongCount) || 0);
        const storedAcc = storedAttempted > 0 ? Math.round((Number(test.correctCount) / storedAttempted) * 100) : 0;
        document.getElementById('stat-accuracy').textContent = `${storedAcc}%`;
        document.getElementById('stat-time').textContent = `${Math.floor(test.durationSeconds / 60)}:${String(test.durationSeconds % 60).padStart(2, '0')}`;
        test.questions.forEach((q, idx) => this.appendReviewRow({ ...q, isCorrect: q.result === 'correct' }, q.number || idx + 1));
        this.showScreen(this.els.resultScreen);
    },

    handleRestart() {
        this.showScreen(document.getElementById('home-screen'));
    },

    formatMathText(text) {
        if (!text || typeof text !== 'string') return text || '';
        let cleaned = text;
        if (cleaned.includes('&lt;') && cleaned.includes('&gt;')) {
            const txt = document.createElement('textarea');
            txt.innerHTML = cleaned;
            cleaned = txt.value;
        }
        if (cleaned.includes('copy-math-container') || cleaned.includes('copy-fraction') || cleaned.includes('copy-big-fraction') || cleaned.includes('<span class="fraction">')) {
            return cleaned.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
                .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');
        }
        return cleaned.replace(/(\d+)\/(\d+)/g, '<span class="fraction"><span class="num">$1</span><span class="den">$2</span></span>');
    },

    updateTranslateButton(q) {
        const btn = this.els.translateQuestionBtn || document.getElementById('translate-question-btn');
        const label = this.els.translateBtnLabel || document.getElementById('translate-btn-label');
        if (!btn || !label) return;

        if (!q) {
            btn.style.display = 'none';
            return;
        }
        btn.style.display = 'inline-flex';

        if (q._isHindi) {
            btn.classList.add('is-translated');
            label.textContent = 'English';
            btn.title = 'Switch back to English';
        } else {
            btn.classList.remove('is-translated');
            label.textContent = 'हिंदी';
            btn.title = 'Translate to Hindi';
        }
    },

    async translateCurrentQuestion() {
        const q = this.state.questions[this.state.currentIndex];
        if (!q) return;

        // If currently translated in Hindi, switch back to English immediately
        if (q._isHindi) {
            q._isHindi = false;
            this.renderQuestion();
            return;
        }

        // If already translated and cached in memory, switch to Hindi instantly
        if (q._hindiTranslation) {
            q._isHindi = true;
            this.renderQuestion();
            return;
        }

        const btn = this.els.translateQuestionBtn || document.getElementById('translate-question-btn');
        const label = this.els.translateBtnLabel || document.getElementById('translate-btn-label');

        if (btn) {
            btn.disabled = true;
            btn.classList.add('loading');
            if (label) label.innerHTML = '<span class="btn-spinner-tiny"></span>';
        }

        try {
            // Translate question stem
            const qPromise = this.translateText(q.question, 'hi');
            // Translate options in parallel
            const optPromises = (q.options || []).map(opt => this.translateText(opt, 'hi'));

            const [translatedQ, ...translatedOpts] = await Promise.all([qPromise, ...optPromises]);

            q._hindiTranslation = {
                question: translatedQ || q.question,
                options: (translatedOpts && translatedOpts.length === q.options.length) ? translatedOpts : q.options
            };
            q._isHindi = true;
        } catch (err) {
            console.error('[Translate Error]:', err);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.classList.remove('loading');
            }
            this.renderQuestion();
        }
    },

    async translateText(text, targetLang = 'hi') {
        if (!text || typeof text !== 'string') return text;
        const trimmed = text.trim();
        if (!trimmed) return text;

        // Skip translation for pure numbers or single letters or simple math symbols
        if (/^[\d\s.,+\-*/÷=²³√%₹$€()]+$/.test(trimmed)) {
            return text;
        }

        // 1. Direct Google GTx Engine call from browser (Fastest, ~80ms, 100% Free)
        try {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(trimmed)}`;
            const res = await fetch(url);
            if (res.ok) {
                const data = await res.json();
                if (data && data[0] && Array.isArray(data[0])) {
                    const result = data[0].map(item => (item && item[0]) ? item[0] : '').join('');
                    if (result && result.trim()) return result.trim();
                }
            }
        } catch (e) {
            // Ad-blocker or browser CORS restriction, try backend fallback
        }

        // 2. Fallback to backend /api/translate proxy
        try {
            const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname.startsWith('192.168.') || window.location.hostname.startsWith('10.') || window.location.hostname.startsWith('172.') || window.location.hostname.endsWith('.local');
            const localHost = window.location.hostname || 'localhost';
            const backendUrl = isLocal ? `http://${localHost}:8000` : (window.BACKEND_URL || 'https://mock-test-backend-crqm.onrender.com');
            const res = await fetch(`${backendUrl}/api/translate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: trimmed, target_lang: targetLang })
            });
            if (res.ok) {
                const data = await res.json();
                if (data && data.translated && data.translated.trim()) {
                    return data.translated.trim();
                }
            }
        } catch (backendErr) {
            console.warn('[Translate Proxy Failed]:', backendErr);
        }

        return text;
    }
};


document.addEventListener('DOMContentLoaded', () => {
    QuizEngine.init();
});
