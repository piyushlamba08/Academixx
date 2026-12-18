const ProgressDashboard = (() => {
    const byId = (id) => document.getElementById(id);
    const escapeHtml = (text) => String(text ?? '').replace(/[&<>'"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[c]));
    const formatDate = (date) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(date));
    const formatTime = (seconds) => `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

    function updateNavActive(activeTab) {
        document.querySelectorAll('.app-nav-link, .mobile-nav-link').forEach(link => {
            if (link.dataset.tab === activeTab) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        });
    }

    async function open(pushHistory = true) {
        updateNavActive('analytics');
        QuizEngine.showScreen(byId('dashboard-screen'), pushHistory);
        await renderDashboard();
    }

    /* ── Helper: Check if test is Mock / Subject / Mistake test (exclude pure Calc Speed drills) ── */
    function isMockTestEligible(test = {}) {
        const topic = (test.topic || '').toLowerCase().trim();
        const src = (test.sourceName || '').toLowerCase().trim();

        // Always include Document Shuffle, PDF/DOCX uploads, AI Mocks, and Mistake drills/retests
        if (
            topic.includes('document shuffle') || src.includes('document shuffle') || topic.includes('doc shuffle') ||
            src.endsWith('.pdf') || src.endsWith('.docx') || src.includes('.pdf') || src.includes('.docx') ||
            topic.includes('ai mock') || src.includes('ai mock') || topic.includes('pdf mock') || src.includes('pdf mock') ||
            topic.includes('mock drill') || topic.includes('mistake') || src.includes('mistake')
        ) {
            return true;
        }

        // Exclude pure Speed Math / Calculation drills (they belong in Calc Speed tab)
        if (src.includes('speed drill')) return false;
        const calcTopics = [
            'addition', 'subtraction', 'multiplication', 'division',
            'square', 'cube', 'square root', 'squareroot', 'tables',
            'percenttofraction', 'fractiontopercent', 'percent → fraction', 'fraction → %',
            'big calculation', 'big calculations', 'mixed calculation', 'speed math', 'mental math'
        ];
        if (calcTopics.includes(topic)) return false;

        return true;
    }

    function isMistakeNotebookEligible(mistake = {}) {
        const topic = (mistake.topic || '').toLowerCase();
        // Disallow standard mental calculation topics and Big Calculations
        const calcTopics = [
            'addition', 'subtraction', 'multiplication', 'division',
            'square', 'cube', 'squareroot', 'square root', 'tables',
            'percenttofraction', 'fractiontopercent', 'mental math',
            'percent → fraction', 'fraction → %', 'random calculation',
            'speed math', 'calculation', 'calculations', 'big calculation',
            'big calculations', 'bigcalc', 'bigcalculation', 'mixed calculation'
        ];
        if (calcTopics.some(ct => topic === ct || topic.startsWith(ct) || topic.includes(ct))) {
            return false;
        }

        // Also check if question itself is a pure mental arithmetic question or big calculation math markup
        const q = (mistake.question || '').toLowerCase();
        if (q.includes('copy-math-container') || q.includes('copy-fraction') || q.includes('copy-whole-num') || q.includes('copy-den') || q.includes('copy-num') || q.includes('copy-op') || q.includes('copy-qmark')) {
            return false;
        }
        if ((q.includes('²') || q.includes('³') || q.includes('√')) && q.length < 30) {
            return false;
        }
        if (/^\d+\s*[\+\-\×\÷\/\*]\s*\d+/.test(q.trim())) {
            return false;
        }

        return true;
    }

    async function openNotebook(pushHistory = true) {
        updateNavActive('notebook');
        QuizEngine.showScreen(byId('notebook-screen'), pushHistory);
        renderNotebook();
    }

    let analyticsTimeframe = 'all'; // 'week' | 'month' | 'year' | 'all'
    let analyticsCursor = new Date();
    let analyticsTopic = 'all';
    let analyticsCompareMode = 'prev'; // 'prev' | 'overall' | 'custom' | 'none'
    let analyticsCompareCursor = new Date(Date.now() - 7 * 86400000);
    let showAllTestHistory = false;

    function getTestTotalQ(t) {
        return Number(t.total) || (Array.isArray(t.questions) ? t.questions.length : 0) || ((Number(t.correctCount) || 0) + (Number(t.wrongCount) || 0) + (Number(t.skippedCount) || 0)) || 0;
    }

    function computeAggregate(list) {
        let correct = 0, wrong = 0, skipped = 0, total = 0, duration = 0;
        let qTimeSum = 0, qTimeCount = 0;

        list.forEach(t => {
            const tq = getTestTotalQ(t);
            correct += (Number(t.correctCount) || 0);
            wrong += (Number(t.wrongCount) || 0);
            skipped += (Number(t.skippedCount) || 0);
            total += tq;
            duration += (Number(t.durationSeconds) || 0);

            const qs = Array.isArray(t.questions) ? t.questions : [];
            if (qs.length > 0) {
                qs.forEach(q => {
                    const s = Number(q.timeSpentSeconds) || 0;
                    if (s > 0) { qTimeSum += s; qTimeCount++; }
                });
            }
        });

        const attempted = correct + wrong;
        const acc = attempted > 0 ? Math.min(100, Math.round((correct / attempted) * 100)) : 0;
        const avgSpeed = qTimeCount > 0
            ? Math.round(qTimeSum / qTimeCount)
            : (attempted > 0 && duration > 0 ? Math.round(duration / attempted) : (total > 0 && duration > 0 ? Math.round(duration / total) : 0));

        return { tests: list.length, correct, wrong, skipped, attempted, total, duration, acc, avgSpeed };
    }

    function getPeriodBounds(tf, cursor) {
        const y = cursor.getFullYear();
        const m = cursor.getMonth();
        const d = cursor.getDate();

        if (tf === 'week') {
            const start = new Date(y, m, d - 6, 0, 0, 0, 0);
            const end = new Date(y, m, d, 23, 59, 59, 999);
            const prevStart = new Date(y, m, d - 13, 0, 0, 0, 0);
            const prevEnd = new Date(y, m, d - 7, 23, 59, 59, 999);
            const sLbl = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
            const eLbl = end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
            return { start, end, prevStart, prevEnd, label: `${sLbl} – ${eLbl}`, prevLabel: 'prev 7 days' };
        }
        if (tf === 'month') {
            const start = new Date(y, m, 1, 0, 0, 0, 0);
            const end = new Date(y, m + 1, 0, 23, 59, 59, 999);
            const prevStart = new Date(y, m - 1, 1, 0, 0, 0, 0);
            const prevEnd = new Date(y, m, 0, 23, 59, 59, 999);
            const label = start.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
            return { start, end, prevStart, prevEnd, label, prevLabel: 'prev month' };
        }
        if (tf === 'year') {
            const start = new Date(y, 0, 1, 0, 0, 0, 0);
            const end = new Date(y, 11, 31, 23, 59, 59, 999);
            const prevStart = new Date(y - 1, 0, 1, 0, 0, 0, 0);
            const prevEnd = new Date(y - 1, 11, 31, 23, 59, 59, 999);
            return { start, end, prevStart, prevEnd, label: String(y), prevLabel: String(y - 1) };
        }
        return { start: null, end: null, prevStart: null, prevEnd: null, label: 'All Time', prevLabel: 'earlier' };
    }

    function filterByBounds(list, start, end) {
        if (!start || !end) return list;
        const sMs = start.getTime();
        const eMs = end.getTime();
        return list.filter(t => {
            const ms = new Date(t.completedAt || 0).getTime();
            return ms >= sMs && ms <= eMs;
        });
    }

    function normalizeTopicInfo(rawTopic = '') {
        let clean = extractCleanTopic(rawTopic || 'General')
            .replace(/\s+and\s+/gi, ' & ')
            .replace(/\s*=\s*/g, ' - ')
            .replace(/\s*-\s*/g, ' - ')
            .replace(/\bintrest\b/gi, 'Interest')
            .replace(/\bcalender\b/gi, 'Calendar')
            .replace(/\s+/g, ' ')
            .trim();
        if (/^si$/i.test(clean)) clean = 'Simple Interest';
        if (!clean) clean = 'General';
        return { key: clean.toLowerCase(), label: clean };
    }

    function formatDeltaBadge(el, diff, suffix = '', higherIsBetter = true, zeroText = 'Steady') {
        if (!el) return;
        if (diff === null || diff === undefined || Number.isNaN(diff)) {
            el.textContent = '';
            el.className = 'kpi-delta';
            return;
        }
        if (diff === 0) {
            el.textContent = `● ${zeroText}`;
            el.className = 'kpi-delta delta-neutral';
            return;
        }
        const improved = higherIsBetter ? diff > 0 : diff < 0;
        if (!higherIsBetter && suffix === 's') {
            el.textContent = diff < 0 ? `${Math.abs(diff)}s faster` : `${Math.abs(diff)}s slower`;
            el.className = `kpi-delta ${improved ? 'delta-up' : 'delta-down'}`;
            return;
        }
        const arrow = diff > 0 ? '▲' : '▼';
        const absVal = Math.abs(diff);
        el.textContent = `${arrow} ${diff > 0 && higherIsBetter ? '+' : ''}${higherIsBetter ? diff : absVal}${suffix}`;
        el.className = `kpi-delta ${improved ? 'delta-up' : 'delta-down'}`;
    }

    function setTimeframe(tf) {
        analyticsTimeframe = tf;
        if (tf === 'week') {
            analyticsCompareCursor = new Date(analyticsCursor.getFullYear(), analyticsCursor.getMonth(), analyticsCursor.getDate() - 7);
        } else if (tf === 'month') {
            analyticsCompareCursor = new Date(analyticsCursor.getFullYear(), analyticsCursor.getMonth() - 1, 1);
        } else if (tf === 'year') {
            analyticsCompareCursor = new Date(analyticsCursor.getFullYear() - 1, 0, 1);
        }
        document.querySelectorAll('#analytics-timeframe-pills .tf-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tf === tf);
        });
        renderDashboard();
    }

    function shiftPeriod(dir) {
        const d = new Date(analyticsCursor);
        if (analyticsTimeframe === 'week') d.setDate(d.getDate() + dir * 7);
        else if (analyticsTimeframe === 'month') d.setMonth(d.getMonth() + dir);
        else if (analyticsTimeframe === 'year') d.setFullYear(d.getFullYear() + dir);
        analyticsCursor = d;
        renderDashboard();
    }

    function resetPeriod() {
        analyticsCursor = new Date();
        renderDashboard();
    }

    function setPeriodFromInput(val) {
        if (!val) return;
        if (analyticsTimeframe === 'week') {
            const [y, m, d] = val.split('-').map(Number);
            if (y && m && d) analyticsCursor = new Date(y, m - 1, d);
        } else if (analyticsTimeframe === 'month') {
            const [y, m] = val.split('-').map(Number);
            if (y && m) analyticsCursor = new Date(y, m - 1, 1);
        } else if (analyticsTimeframe === 'year') {
            const y = Number(val);
            if (y) analyticsCursor = new Date(y, 0, 1);
        }
        renderDashboard();
    }

    function setCompareMode(mode) {
        analyticsCompareMode = mode || 'prev';
        renderDashboard();
    }

    function setCompareCustom(val) {
        if (!val) return;
        if (analyticsTimeframe === 'week') {
            const [y, m, d] = val.split('-').map(Number);
            if (y && m && d) analyticsCompareCursor = new Date(y, m - 1, d);
        } else if (analyticsTimeframe === 'month') {
            const [y, m] = val.split('-').map(Number);
            if (y && m) analyticsCompareCursor = new Date(y, m - 1, 1);
        } else if (analyticsTimeframe === 'year') {
            const y = Number(val);
            if (y) analyticsCompareCursor = new Date(y, 0, 1);
        }
        renderDashboard();
    }

    function setAnalyticsTopic(topic) {
        analyticsTopic = topic || 'all';
        renderDashboard();
    }

    function fmtDateInput(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function fmtMonthInput(d) {
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    }

    function syncPeriodPickers(eligibleTests) {
        const periodNav = byId('analytics-period-nav');
        const dateIn = byId('analytics-date-picker');
        const monthIn = byId('analytics-month-picker');
        const yearSel = byId('analytics-year-picker');

        const compareGroup = byId('analytics-compare-group');
        const compareModeEl = byId('analytics-compare-mode');
        const customWrap = byId('analytics-compare-custom-wrap');
        const cmpDate = byId('analytics-compare-date');
        const cmpMonth = byId('analytics-compare-month');
        const cmpYear = byId('analytics-compare-year');

        const yearsSet = new Set([new Date().getFullYear(), analyticsCursor.getFullYear(), analyticsCompareCursor.getFullYear()]);
        eligibleTests.forEach(t => {
            const y = new Date(t.completedAt || 0).getFullYear();
            if (Number.isFinite(y) && y > 2000) yearsSet.add(y);
        });
        const sortedYears = [...yearsSet].sort((a, b) => b - a);
        const yearOptsHtml = sortedYears.map(y => `<option value="${y}">${y}</option>`).join('');

        if (periodNav) periodNav.style.display = analyticsTimeframe === 'all' ? 'none' : 'flex';
        if (dateIn) {
            dateIn.style.display = analyticsTimeframe === 'week' ? 'inline-block' : 'none';
            dateIn.value = fmtDateInput(analyticsCursor);
        }
        if (monthIn) {
            monthIn.style.display = analyticsTimeframe === 'month' ? 'inline-block' : 'none';
            monthIn.value = fmtMonthInput(analyticsCursor);
        }
        if (yearSel) {
            yearSel.style.display = analyticsTimeframe === 'year' ? 'inline-block' : 'none';
            yearSel.innerHTML = yearOptsHtml;
            yearSel.value = String(analyticsCursor.getFullYear());
        }

        if (compareGroup) compareGroup.style.display = 'flex';
        if (compareModeEl) {
            const prevOpt = compareModeEl.querySelector('option[value="prev"]');
            const customOpt = compareModeEl.querySelector('option[value="custom"]');
            if (prevOpt) {
                prevOpt.textContent = analyticsTimeframe === 'week' ? 'Previous 7 Days'
                    : (analyticsTimeframe === 'month' ? 'Previous Month'
                    : (analyticsTimeframe === 'year' ? 'Previous Year' : 'Earlier vs Recent'));
            }
            if (customOpt) {
                customOpt.disabled = (analyticsTimeframe === 'all');
                customOpt.textContent = analyticsTimeframe === 'week' ? 'Pick Another Date...'
                    : (analyticsTimeframe === 'month' ? 'Pick Another Month...'
                    : (analyticsTimeframe === 'year' ? 'Pick Another Year...' : 'Pick Another...'));
            }
            if (analyticsTimeframe === 'all' && analyticsCompareMode === 'custom') {
                analyticsCompareMode = 'prev';
            }
            compareModeEl.value = analyticsCompareMode;
        }

        const showCustom = analyticsCompareMode === 'custom' && analyticsTimeframe !== 'all';
        if (customWrap) customWrap.style.display = showCustom ? 'flex' : 'none';
        if (cmpDate) {
            cmpDate.style.display = showCustom && analyticsTimeframe === 'week' ? 'inline-block' : 'none';
            cmpDate.value = fmtDateInput(analyticsCompareCursor);
        }
        if (cmpMonth) {
            cmpMonth.style.display = showCustom && analyticsTimeframe === 'month' ? 'inline-block' : 'none';
            cmpMonth.value = fmtMonthInput(analyticsCompareCursor);
        }
        if (cmpYear) {
            cmpYear.style.display = showCustom && analyticsTimeframe === 'year' ? 'inline-block' : 'none';
            cmpYear.innerHTML = yearOptsHtml;
            cmpYear.value = String(analyticsCompareCursor.getFullYear());
        }
    }

    let lastChartPoints = [];

    function showChartTooltip(idx) {
        const p = lastChartPoints[idx];
        const tt = byId('trend-hover-tooltip');
        if (!p || !tt || p.tests <= 0) return;

        const tier = p.acc >= 75 ? 'good' : (p.acc >= 50 ? 'mid' : 'bad');
        const deltaHtml = p.prevAcc !== null && p.prevAcc !== undefined
            ? (() => {
                const d = p.acc - p.prevAcc;
                if (d === 0) return '<div class="tt-delta">Same as previous point</div>';
                return `<div class="tt-delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? `▲ +${d}%` : `▼ ${d}%`} vs previous point</div>`;
            })()
            : '';

        tt.innerHTML = `
            <div class="tt-head">
                <span class="tt-title">${escapeHtml(p.label)}</span>
                <span class="tt-acc ${tier}">${p.acc}%</span>
            </div>
            <div class="tt-row"><span>Tests &amp; Questions</span><b>${p.tests} test${p.tests > 1 ? 's' : ''} · ${p.totalQ} Qs</b></div>
            <div class="tt-row"><span>Correct / Wrong</span><b>${p.correct} ✓ · ${p.wrong} ✗</b></div>
            <div class="tt-row"><span>Avg Time / Q</span><b>${p.avgSpeed ? `${p.avgSpeed}s` : '—'}</b></div>
            ${deltaHtml}
        `;
        const leftPct = Math.max(14, Math.min(86, (p.x / 680) * 100));
        const topPct = Math.max(22, Math.min(85, (p.y / 205) * 100));
        tt.style.left = `${leftPct.toFixed(1)}%`;
        tt.style.top = `${topPct.toFixed(1)}%`;
        tt.style.display = 'block';
    }

    function hideChartTooltip() {
        const tt = byId('trend-hover-tooltip');
        if (tt) tt.style.display = 'none';
    }

    function renderTrendChart(tf, testsInPeriod, cursor, allTopicTests) {
        const container = byId('analytics-trend-chart');
        const titleEl = byId('trend-chart-title');
        const subEl = byId('trend-chart-sub');
        if (!container) return;

        let buckets = [];

        if (tf === 'week') {
            if (titleEl) titleEl.textContent = 'Last 7 Days Accuracy Trajectory';
            if (subEl) subEl.textContent = 'Day-by-day performance for the 7-day window ending on selected date';
            for (let i = 6; i >= 0; i--) {
                const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - i);
                const s = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
                const e = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
                const dayTests = filterByBounds(allTopicTests, s, e);
                const agg = computeAggregate(dayTests);
                buckets.push({
                    label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
                    acc: agg.acc,
                    tests: agg.tests,
                    totalQ: agg.total,
                    correct: agg.correct,
                    wrong: agg.wrong,
                    avgSpeed: agg.avgSpeed,
                    highlight: i === 0
                });
            }
        } else if (tf === 'month') {
            const monthLabel = cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
            if (titleEl) titleEl.textContent = `Weekly Accuracy (${monthLabel})`;
            if (subEl) subEl.textContent = 'Hover or tap any point to inspect that week';
            const yr = cursor.getFullYear();
            const mo = cursor.getMonth();
            const daysInMonth = new Date(yr, mo + 1, 0).getDate();
            const weekRanges = [
                [1, 7],
                [8, 14],
                [15, 21],
                [22, 28],
                ...(daysInMonth > 28 ? [[29, daysInMonth]] : [])
            ];
            buckets = weekRanges.map(([startDay, endDay], idx) => {
                const s = new Date(yr, mo, startDay, 0, 0, 0, 0);
                const e = new Date(yr, mo, endDay, 23, 59, 59, 999);
                const wTests = filterByBounds(testsInPeriod, s, e);
                const agg = computeAggregate(wTests);
                return {
                    label: `W${idx + 1} (${startDay}–${endDay})`,
                    acc: agg.acc,
                    tests: agg.tests,
                    totalQ: agg.total,
                    correct: agg.correct,
                    wrong: agg.wrong,
                    avgSpeed: agg.avgSpeed
                };
            });
        } else if (tf === 'year') {
            if (titleEl) titleEl.textContent = `Monthly Accuracy (${cursor.getFullYear()})`;
            if (subEl) subEl.textContent = 'Hover or tap any month to see full stats';
            const yr = cursor.getFullYear();
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            buckets = months.map((mName, idx) => {
                const s = new Date(yr, idx, 1, 0, 0, 0, 0);
                const e = new Date(yr, idx + 1, 0, 23, 59, 59, 999);
                const mTests = filterByBounds(allTopicTests, s, e);
                const agg = computeAggregate(mTests);
                return { label: mName, acc: agg.acc, tests: agg.tests, totalQ: agg.total, correct: agg.correct, wrong: agg.wrong, avgSpeed: agg.avgSpeed };
            });
        } else {
            if (titleEl) titleEl.textContent = 'Overall Progress Over Time';
            if (subEl) subEl.textContent = 'Hover or tap any point to see full breakdown';
            const sorted = [...testsInPeriod].sort((a, b) => new Date(a.completedAt || 0) - new Date(b.completedAt || 0));
            const allAgg = computeAggregate(sorted);
            if (allAgg.tests > 0) {
                buckets.push({
                    label: 'All Avg',
                    acc: allAgg.acc,
                    tests: allAgg.tests,
                    totalQ: allAgg.total,
                    correct: allAgg.correct,
                    wrong: allAgg.wrong,
                    avgSpeed: allAgg.avgSpeed,
                    highlight: true
                });
            }
            const monthMap = {};
            sorted.forEach(t => {
                const dt = new Date(t.completedAt || 0);
                const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
                if (!monthMap[key]) monthMap[key] = { label: dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), list: [] };
                monthMap[key].list.push(t);
            });
            const monthVals = Object.values(monthMap);
            monthVals.slice(-6).forEach(g => {
                const agg = computeAggregate(g.list);
                buckets.push({ label: g.label, acc: agg.acc, tests: agg.tests, totalQ: agg.total, correct: agg.correct, wrong: agg.wrong, avgSpeed: agg.avgSpeed });
            });
            if (sorted.length > 0) {
                const recent5 = sorted.slice(-Math.min(5, sorted.length));
                const recentAgg = computeAggregate(recent5);
                buckets.push({
                    label: `Recent ${recent5.length}`,
                    acc: recentAgg.acc,
                    tests: recentAgg.tests,
                    totalQ: recentAgg.total,
                    correct: recentAgg.correct,
                    wrong: recentAgg.wrong,
                    avgSpeed: recentAgg.avgSpeed,
                    highlight: true
                });
            }
        }

        if (!buckets.length || buckets.every(b => b.tests === 0)) {
            container.innerHTML = `<div class="trend-empty-state"><i class="ph-bold ph-chart-bar"></i> No test activity in this period to plot.</div>`;
            return;
        }

        // For All Time, plot chronological sessions/months (without duplicating summary bars inside the curve)
        const chartBuckets = tf === 'all' ? buckets.filter(b => b.label !== 'All Avg') : buckets;
        const activeBuckets = chartBuckets.filter(b => b.tests > 0);

        // Build full-width responsive SVG Line + Area Chart
        const W = 680, H = 205;
        const padL = 38, padR = 22, padT = 22, padB = 34;
        const plotW = W - padL - padR;
        const plotH = H - padT - padB;
        const n = chartBuckets.length;

        const pts = chartBuckets.map((b, i) => {
            const x = n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW;
            const y = b.tests > 0 ? padT + ((100 - b.acc) / 100) * plotH : null;
            return { ...b, x, y };
        });

        const validPts = pts.filter(p => p.y !== null);
        let linePath = '';
        let areaPath = '';
        if (validPts.length >= 2) {
            linePath = validPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
            areaPath = `${linePath} L ${validPts[validPts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${validPts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
        }

        // Reference average line
        const avgAcc = activeBuckets.length
            ? Math.round(activeBuckets.reduce((s, b) => s + b.acc, 0) / activeBuckets.length)
            : 0;
        const avgY = padT + ((100 - avgAcc) / 100) * plotH;
        const avgLegendEl = byId('trend-avg-legend');
        if (avgLegendEl) avgLegendEl.textContent = `Your Avg (${avgAcc}%)`;

        // Attach prevAcc to each active point for hover delta
        let lastSeenAcc = null;
        pts.forEach(p => {
            if (p.tests > 0) {
                p.prevAcc = lastSeenAcc;
                lastSeenAcc = p.acc;
            }
        });
        lastChartPoints = pts;

        const yTicks = [100, 75, 50, 25, 0];
        const gridSvg = yTicks.map(val => {
            const y = (padT + ((100 - val) / 100) * plotH).toFixed(1);
            return `
                <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="svg-grid-line" />
                <text x="${padL - 8}" y="${Number(y) + 3}" text-anchor="end" class="svg-axis-label">${val}%</text>
            `;
        }).join('');

        const dotsSvg = pts.map((p, idx) => {
            const labelEl = `<text x="${p.x.toFixed(1)}" y="${H - 10}" text-anchor="middle" class="svg-axis-label ${p.highlight ? 'is-hi' : ''}">${escapeHtml(p.label)}</text>`;
            if (p.y === null) {
                return `${labelEl}<circle cx="${p.x.toFixed(1)}" cy="${(padT + plotH).toFixed(1)}" r="3" class="svg-dot-empty" />`;
            }
            const color = p.acc >= 75 ? '#10b981' : (p.acc >= 50 ? '#f59e0b' : '#ef4444');
            return `
                ${labelEl}
                <g class="svg-point-group">
                    <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="5.5" fill="${color}" stroke="var(--card-bg)" stroke-width="2" />
                    <text x="${p.x.toFixed(1)}" y="${Math.max(12, p.y - 10).toFixed(1)}" text-anchor="middle" class="svg-val-label">${p.acc}%</text>
                    <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="16" fill="transparent" class="svg-hit-target"
                        onmouseenter="ProgressDashboard.showChartTooltip(${idx})"
                        onmouseleave="ProgressDashboard.hideChartTooltip()"
                        onclick="ProgressDashboard.showChartTooltip(${idx})" />
                </g>
            `;
        }).join('');

        // Compute Right-Side Key Insights
        const sortedByAcc = [...activeBuckets].sort((a, b) => b.acc - a.acc);
        const bestBucket = sortedByAcc[0];
        const worstBucket = sortedByAcc[sortedByAcc.length - 1];

        const speedBuckets = activeBuckets.filter(b => b.avgSpeed > 0);
        let speedInsight = 'No timing data yet';
        if (speedBuckets.length >= 2) {
            const firstS = speedBuckets[0].avgSpeed;
            const lastS = speedBuckets[speedBuckets.length - 1].avgSpeed;
            const sDiff = lastS - firstS;
            speedInsight = sDiff < 0
                ? `${firstS}s → ${lastS}s (${Math.abs(sDiff)}s faster/Q)`
                : (sDiff > 0 ? `${firstS}s → ${lastS}s (+${sDiff}s slower/Q)` : `Steady at ${lastS}s/Q`);
        } else if (speedBuckets.length === 1) {
            speedInsight = `Avg ${speedBuckets[0].avgSpeed}s per question`;
        }

        const targetHits = testsInPeriod.filter(t => {
            const c = Number(t.correctCount) || 0;
            const w = Number(t.wrongCount) || 0;
            const att = c + w;
            return att > 0 && (c / att) >= 0.75;
        }).length;
        const hitRate = testsInPeriod.length ? Math.round((targetHits / testsInPeriod.length) * 100) : 0;

        container.innerHTML = `
            <div class="trend-split-layout">
                <div class="trend-svg-panel">
                    <div id="trend-hover-tooltip" class="trend-hover-tooltip" style="display:none;"></div>
                    <svg viewBox="0 0 ${W} ${H}" class="trend-svg-chart" preserveAspectRatio="none">
                        <defs>
                            <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stop-color="#6366f1" stop-opacity="0.32" />
                                <stop offset="100%" stop-color="#6366f1" stop-opacity="0.02" />
                            </linearGradient>
                        </defs>
                        ${gridSvg}
                        ${activeBuckets.length ? `<line x1="${padL}" y1="${avgY.toFixed(1)}" x2="${W - padR}" y2="${avgY.toFixed(1)}" class="svg-avg-line" />` : ''}
                        ${areaPath ? `<path d="${areaPath}" fill="url(#trendAreaGrad)" />` : ''}
                        ${linePath ? `<path d="${linePath}" fill="none" stroke="#6366f1" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" />` : ''}
                        ${dotsSvg}
                    </svg>
                </div>
                <div class="trend-insights-panel">
                    <div class="insight-row">
                        <span class="insight-icon good"><i class="ph-bold ph-trophy"></i></span>
                        <div class="insight-body">
                            <span class="insight-lbl">Best Period</span>
                            <strong class="insight-val">${bestBucket ? `${escapeHtml(bestBucket.label)} (${bestBucket.acc}%)` : '—'}</strong>
                        </div>
                    </div>
                    <div class="insight-row">
                        <span class="insight-icon bad"><i class="ph-bold ph-warning-circle"></i></span>
                        <div class="insight-body">
                            <span class="insight-lbl">Weakest Period</span>
                            <strong class="insight-val">${worstBucket ? `${escapeHtml(worstBucket.label)} (${worstBucket.acc}%)` : '—'}</strong>
                        </div>
                    </div>
                    <div class="insight-row">
                        <span class="insight-icon info"><i class="ph-bold ph-gauge"></i></span>
                        <div class="insight-body">
                            <span class="insight-lbl">Speed Change</span>
                            <strong class="insight-val">${escapeHtml(speedInsight)}</strong>
                        </div>
                    </div>
                    <div class="insight-row">
                        <span class="insight-icon purple"><i class="ph-bold ph-check-square-offset"></i></span>
                        <div class="insight-body">
                            <span class="insight-lbl">Scored 75%+</span>
                            <strong class="insight-val">${targetHits} of ${testsInPeriod.length} tests (${hitRate}%)</strong>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    async function renderDashboard() {
        const [allTests, streak] = await Promise.all([
            ProgressStore.getTests(),
            ProgressStore.getBestStreak()
        ]);
        // Only include AI Mock Tests and Document Shuffle tests on this page
        const eligibleTests = allTests.filter(isMockTestEligible);

        byId('dashboard-empty').style.display = eligibleTests.length ? 'none' : 'block';
        byId('dashboard-content').style.display = eligibleTests.length ? 'block' : 'none';
        if (!eligibleTests.length) return;

        // Populate Topic Filter Dropdown dynamically (merged & typo-normalized)
        const topicSelect = byId('analytics-topic-filter');
        const topicOptionMap = {};
        eligibleTests.forEach(t => {
            const info = normalizeTopicInfo(t.topic || 'General');
            if (!topicOptionMap[info.key]) topicOptionMap[info.key] = info.label;
        });
        const sortedTopicEntries = Object.entries(topicOptionMap).sort((a, b) => a[1].localeCompare(b[1]));
        if (topicSelect) {
            topicSelect.innerHTML = `<option value="all">All Topics (${eligibleTests.length})</option>` +
                sortedTopicEntries.map(([k, lbl]) => `<option value="${escapeHtml(k)}">${escapeHtml(lbl)}</option>`).join('');
            if (analyticsTopic !== 'all' && !topicOptionMap[analyticsTopic]) {
                analyticsTopic = 'all';
            }
            topicSelect.value = analyticsTopic;
        }

        // Sync timeframe pills, native period pickers, and comparison controls
        document.querySelectorAll('#analytics-timeframe-pills .tf-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tf === analyticsTimeframe);
        });
        syncPeriodPickers(eligibleTests);
        const bounds = getPeriodBounds(analyticsTimeframe, analyticsCursor);

        // Filter by normalized topic first, then by period
        const topicFiltered = analyticsTopic === 'all'
            ? eligibleTests
            : eligibleTests.filter(t => normalizeTopicInfo(t.topic || 'General').key === analyticsTopic);

        const tests = filterByBounds(topicFiltered, bounds.start, bounds.end);

        // Comparison logic based on analyticsCompareMode ('prev' | 'overall' | 'custom' | 'none')
        let currentAgg = computeAggregate(tests);
        let compareBaseAgg = currentAgg;
        let compareBaseLabel = bounds.label;
        let prevAgg = null;
        let compareLabel = bounds.prevLabel;
        let accDiff = null;
        let speedDiff = null;
        let testsDiff = null;

        if (analyticsCompareMode !== 'none') {
            if (analyticsCompareMode === 'overall') {
                if (topicFiltered.length > 0 && tests.length > 0) {
                    prevAgg = computeAggregate(topicFiltered);
                    compareLabel = 'All-Time Avg';
                    accDiff = currentAgg.acc - prevAgg.acc;
                    speedDiff = (currentAgg.avgSpeed > 0 && prevAgg.avgSpeed > 0) ? (currentAgg.avgSpeed - prevAgg.avgSpeed) : null;
                }
            } else if (analyticsCompareMode === 'custom' && analyticsTimeframe !== 'all') {
                const cmpBounds = getPeriodBounds(analyticsTimeframe, analyticsCompareCursor);
                const cmpTests = filterByBounds(topicFiltered, cmpBounds.start, cmpBounds.end);
                compareLabel = cmpBounds.label;
                if (cmpTests.length > 0 && tests.length > 0) {
                    prevAgg = computeAggregate(cmpTests);
                    accDiff = currentAgg.acc - prevAgg.acc;
                    speedDiff = (currentAgg.avgSpeed > 0 && prevAgg.avgSpeed > 0) ? (currentAgg.avgSpeed - prevAgg.avgSpeed) : null;
                    testsDiff = currentAgg.tests - prevAgg.tests;
                } else {
                    testsDiff = currentAgg.tests - cmpTests.length;
                }
            } else if (analyticsTimeframe === 'all') {
                if (topicFiltered.length >= 2) {
                    const chronological = [...topicFiltered].sort((a, b) => new Date(a.completedAt || 0) - new Date(b.completedAt || 0));
                    const mid = Math.floor(chronological.length / 2);
                    const earlierHalf = chronological.slice(0, mid);
                    const recentHalf = chronological.slice(mid);
                    compareBaseAgg = computeAggregate(recentHalf);
                    compareBaseLabel = `Recent ${recentHalf.length}`;
                    prevAgg = computeAggregate(earlierHalf);
                    compareLabel = `Earlier ${earlierHalf.length}`;
                    accDiff = compareBaseAgg.acc - prevAgg.acc;
                    speedDiff = (compareBaseAgg.avgSpeed > 0 && prevAgg.avgSpeed > 0) ? (compareBaseAgg.avgSpeed - prevAgg.avgSpeed) : null;
                }
            } else {
                const prevTests = filterByBounds(topicFiltered, bounds.prevStart, bounds.prevEnd);
                if (prevTests.length > 0 && tests.length > 0) {
                    prevAgg = computeAggregate(prevTests);
                    accDiff = currentAgg.acc - prevAgg.acc;
                    speedDiff = (currentAgg.avgSpeed > 0 && prevAgg.avgSpeed > 0) ? (currentAgg.avgSpeed - prevAgg.avgSpeed) : null;
                    testsDiff = currentAgg.tests - prevAgg.tests;
                } else if (prevTests.length > 0) {
                    prevAgg = computeAggregate(prevTests);
                    testsDiff = currentAgg.tests - prevAgg.tests;
                }
            }
        }

        // Update 4 KPI Cards
        byId('dash-accuracy').textContent = tests.length ? `${currentAgg.acc}%` : '—';
        byId('dash-calc-speed').textContent = currentAgg.avgSpeed > 0 ? `${currentAgg.avgSpeed}s` : '—';
        byId('dash-tests').textContent = currentAgg.tests;
        const testsSub = byId('dash-tests-sub');
        if (testsSub) testsSub.textContent = `Tests (${currentAgg.total} Qs)`;
        const cwEl = byId('dash-correct-wrong');
        if (cwEl) cwEl.textContent = `${currentAgg.correct} / ${currentAgg.wrong}`;

        const streakPill = byId('dash-streak-pill');
        if (streakPill) streakPill.textContent = `🔥 Best: ${streak}`;

        formatDeltaBadge(byId('dash-delta-accuracy'), accDiff, '%', true, 'Steady');
        formatDeltaBadge(byId('dash-delta-speed'), speedDiff, 's', false, 'Same speed');
        formatDeltaBadge(byId('dash-delta-tests'), testsDiff, ' tests', true, 'Same');

        // Update Process Verdict Banner
        const verdictEl = byId('analytics-verdict-banner');
        const verdictTitle = byId('verdict-title');
        const verdictSub = byId('verdict-subtitle');
        if (verdictEl && verdictTitle && verdictSub) {
            if (!tests.length) {
                verdictEl.className = 'analytics-verdict-banner verdict-neutral';
                verdictEl.querySelector('.verdict-icon').innerHTML = '<i class="ph-bold ph-calendar-blank"></i>';
                verdictTitle.textContent = `No Tests Logged for ${bounds.label}`;
                verdictSub.textContent = 'Pick another date/month/year above or switch to All Time to inspect your progress.';
            } else if (accDiff !== null && prevAgg) {
                const sideBySide = `${compareBaseLabel}: ${compareBaseAgg.acc}% (${compareBaseAgg.avgSpeed || 0}s/Q) vs ${compareLabel}: ${prevAgg.acc}% (${prevAgg.avgSpeed || 0}s/Q)`;
                if (accDiff > 0) {
                    verdictEl.className = 'analytics-verdict-banner verdict-up';
                    verdictEl.querySelector('.verdict-icon').innerHTML = '<i class="ph-bold ph-trend-up"></i>';
                    verdictTitle.textContent = `Accuracy is ${compareBaseAgg.acc}% (up ${accDiff}% from ${prevAgg.acc}% in ${compareLabel})`;
                    verdictSub.textContent = sideBySide;
                } else if (accDiff < 0) {
                    verdictEl.className = 'analytics-verdict-banner verdict-down';
                    verdictEl.querySelector('.verdict-icon').innerHTML = '<i class="ph-bold ph-trend-down"></i>';
                    verdictTitle.textContent = `Accuracy is ${compareBaseAgg.acc}% (down ${Math.abs(accDiff)}% from ${prevAgg.acc}% in ${compareLabel})`;
                    verdictSub.textContent = sideBySide;
                } else {
                    verdictEl.className = 'analytics-verdict-banner verdict-neutral';
                    verdictEl.querySelector('.verdict-icon').innerHTML = '<i class="ph-bold ph-equals"></i>';
                    verdictTitle.textContent = `Accuracy is steady at ${compareBaseAgg.acc}% (same as ${compareLabel})`;
                    verdictSub.textContent = sideBySide;
                }
            } else {
                verdictEl.className = 'analytics-verdict-banner verdict-neutral';
                verdictEl.querySelector('.verdict-icon').innerHTML = '<i class="ph-bold ph-chart-line-up"></i>';
                verdictTitle.textContent = `${bounds.label}: ${currentAgg.acc}% Accuracy across ${currentAgg.tests} Test(s)`;
                verdictSub.textContent = analyticsCompareMode === 'none'
                    ? `${currentAgg.total} Qs completed (${currentAgg.avgSpeed ? `${currentAgg.avgSpeed}s/Q avg` : 'speed tracked'}).`
                    : `No tests found in ${compareLabel} to compare against.`;
            }
        }

        // Render Trend Chart
        renderTrendChart(analyticsTimeframe, tests, analyticsCursor, topicFiltered);

        // Render Topic-Wise Mastery with merged/normalized topics
        const topics = {};
        tests.forEach(t => {
            const info = normalizeTopicInfo(t.topic || 'General');
            if (!topics[info.key]) topics[info.key] = { label: info.label, rawTopic: t.topic || 'General', list: [] };
            topics[info.key].list.push(t);
        });

        const topicSummaryEl = byId('topic-summary');
        if (!tests.length) {
            topicSummaryEl.innerHTML = `<div class="trend-empty-state" style="grid-column: 1 / -1;">No topic breakdown for ${escapeHtml(bounds.label)}.</div>`;
        } else {
            topicSummaryEl.innerHTML = Object.values(topics).map(({ label, rawTopic, list: tList }) => {
                const agg = computeAggregate(tList);
                let badgeClass = 'status-good';
                if (agg.acc < 50) badgeClass = 'status-bad';
                else if (agg.acc < 75) badgeClass = 'status-mid';

                // Topic internal trend (recent half vs earlier half)
                let topicTrendHtml = '<span class="topic-trend-pill neutral">1st Attempt</span>';
                if (tList.length >= 2) {
                    const chrono = [...tList].sort((a, b) => new Date(a.completedAt || 0) - new Date(b.completedAt || 0));
                    const mid = Math.floor(chrono.length / 2);
                    const earlyAcc = computeAggregate(chrono.slice(0, mid)).acc;
                    const lateAcc = computeAggregate(chrono.slice(mid)).acc;
                    const delta = lateAcc - earlyAcc;
                    if (delta > 0) topicTrendHtml = `<span class="topic-trend-pill up">Improving +${delta}%</span>`;
                    else if (delta < 0) topicTrendHtml = `<span class="topic-trend-pill down">Dropping ${delta}%</span>`;
                    else topicTrendHtml = `<span class="topic-trend-pill neutral">Steady</span>`;
                }

                const subjLabel = detectSubject(rawTopic);

                return `
                <div class="modern-topic-card">
                    <div class="topic-card-header">
                        <div class="topic-title-box">
                            <span class="topic-tag-pill">${escapeHtml(subjLabel)}</span>
                            <h4>${escapeHtml(label)}</h4>
                        </div>
                        <div class="topic-badges-col">
                            <span class="topic-acc-badge ${badgeClass}">${agg.acc}%</span>
                            ${topicTrendHtml}
                        </div>
                    </div>
                    <div class="topic-progress-track">
                        <div class="topic-progress-fill" style="width: ${agg.acc}%"></div>
                    </div>
                    <div class="topic-stats-footer">
                        <span><b>${agg.tests}</b> test${agg.tests > 1 ? 's' : ''} (${agg.total} Qs${agg.avgSpeed ? ` · ${agg.avgSpeed}s/Q` : ''})</span>
                        <span><i class="ph-bold ph-check text-green"></i> ${agg.correct} &nbsp; <i class="ph-bold ph-x text-red"></i> ${agg.wrong}</span>
                    </div>
                </div>`;
            }).join('');
        }

        // Render Filtered Test History (show latest 6 with Show All toggle)
        const historyEl = byId('test-history');
        if (!tests.length) {
            historyEl.innerHTML = `<div class="trend-empty-state">No test attempts logged for ${escapeHtml(bounds.label)}.</div>`;
        } else {
            const visibleHistory = showAllTestHistory ? tests : tests.slice(0, 6);
            const cardsHtml = visibleHistory.map(t => {
                const totalQ = getTestTotalQ(t);
                const correct = Number(t.correctCount) || 0;
                const wrong = Number(t.wrongCount) || 0;
                const skipped = Number(t.skippedCount) || 0;
                const attempted = correct + wrong;
                const acc = attempted > 0 ? Math.min(100, Math.round((correct / attempted) * 100)) : 0;
                const topicName = escapeHtml(t.topic || 'Mock Drill');
                const dateStr = formatDate(t.completedAt);
                const timeStr = formatTime(t.durationSeconds);
                const isGoodAcc = acc >= 75;
                const isMidAcc = acc >= 40 && acc < 75;
                const accClass = isGoodAcc ? 'acc-pill-good' : (isMidAcc ? 'acc-pill-mid' : 'acc-pill-low');

                return `
                <div class="history-item-card" onclick="ProgressDashboard.openTest('${t.id}')">
                    <div class="history-left">
                        <div class="history-icon-box">
                            <i class="ph-fill ph-chart-polar"></i>
                        </div>
                        <div class="history-meta">
                            <div class="history-topic-title">${topicName}</div>
                            <div class="history-meta-badges">
                                <span class="meta-chip"><i class="ph-bold ph-calendar-blank"></i> ${dateStr}</span>
                                <span class="meta-chip"><i class="ph-bold ph-timer"></i> ${timeStr}</span>
                                <span class="meta-chip"><i class="ph-bold ph-list-numbers"></i> ${totalQ} Qs</span>
                            </div>
                        </div>
                    </div>
                    <div class="history-right">
                        <div class="history-score-col">
                            <div class="history-score-val"><b>${correct}</b><span class="history-score-total">/${totalQ}</span></div>
                            <span class="history-acc-pill ${accClass}">${acc}%</span>
                        </div>
                        <button type="button" class="history-delete-btn" title="Delete test log permanently" onclick="event.stopPropagation(); ProgressDashboard.deleteSingleTest('${t.id}')">
                            <i class="ph-bold ph-trash"></i>
                        </button>
                        <i class="ph-bold ph-caret-right history-arrow"></i>
                    </div>
                </div>`;
            }).join('');

            const toggleBtnHtml = tests.length > 6 ? `
                <div class="history-show-more-wrap">
                    <button type="button" class="history-show-more-btn" onclick="ProgressDashboard.toggleShowAllHistory()">
                        ${showAllTestHistory ? 'Show Latest 6' : `Show All ${tests.length} Attempts`}
                    </button>
                </div>` : '';

            historyEl.innerHTML = cardsHtml + toggleBtnHtml;
        }
    }

    function toggleShowAllHistory() {
        showAllTestHistory = !showAllTestHistory;
        renderDashboard();
    }

    async function deleteSingleTest(id) {
        if (!id) return;
        if (!confirm('Are you sure you want to delete this test log? It will be permanently removed from the database and analytics.')) {
            return;
        }

        try {
            if (typeof ProgressStore !== 'undefined' && ProgressStore.deleteTest) {
                await ProgressStore.deleteTest(id);
            }
            await renderDashboard();
            if (typeof refreshHomeStats === 'function') {
                await refreshHomeStats();
            }
        } catch (err) {
            console.error('Failed to delete test log:', err);
        }
    }

    async function openTest(id) {
        const tests = await ProgressStore.getTests();
        const test = tests.find(t => t.id === id);
        if (!test) return;
        QuizEngine.showStoredResult(test);
    }

    let selectedMistakeKeys = new Set();
    let currentVisibleMistakes = [];

    function updateSelectionUI() {
        const count = selectedMistakeKeys.size;
        const btn = byId('practice-selected-btn');
        const btnCount = byId('selected-btn-count');
        const badge = byId('selection-count-badge');
        const selectAllCb = byId('select-all-mistakes-cb');

        if (btnCount) btnCount.textContent = count;
        if (btn) btn.disabled = count === 0;

        if (badge) {
            if (count > 0) {
                badge.textContent = `${count} selected`;
                badge.style.display = 'inline-block';
            } else {
                badge.style.display = 'none';
            }
        }

        if (selectAllCb) {
            const totalVisible = currentVisibleMistakes.length;
            if (totalVisible > 0 && count === totalVisible) {
                selectAllCb.checked = true;
                selectAllCb.indeterminate = false;
            } else if (count > 0 && count < totalVisible) {
                selectAllCb.checked = false;
                selectAllCb.indeterminate = true;
            } else {
                selectAllCb.checked = false;
                selectAllCb.indeterminate = false;
            }
        }
    }

    function toggleMistakeSelect(encodedKey, isChecked) {
        const key = decodeURIComponent(encodedKey);
        if (isChecked) {
            selectedMistakeKeys.add(key);
        } else {
            selectedMistakeKeys.delete(key);
        }

        document.querySelectorAll('.modern-mistake-card').forEach(card => {
            const cb = card.querySelector('.mistake-select-cb');
            if (cb && cb.dataset.key === encodedKey) {
                if (isChecked) card.classList.add('card-selected');
                else card.classList.remove('card-selected');
            }
        });

        updateSelectionUI();
    }

    function toggleSelectAll(isChecked) {
        currentVisibleMistakes.forEach(m => {
            if (isChecked) selectedMistakeKeys.add(m.key);
            else selectedMistakeKeys.delete(m.key);
        });

        document.querySelectorAll('.modern-mistake-card').forEach(card => {
            const cb = card.querySelector('.mistake-select-cb');
            if (cb) cb.checked = isChecked;
            if (isChecked) card.classList.add('card-selected');
            else card.classList.remove('card-selected');
        });

        updateSelectionUI();
    }

    async function practiceSelectedMistakes() {
        if (!selectedMistakeKeys.size) return;
        const selectedMistakes = currentVisibleMistakes.filter(m => selectedMistakeKeys.has(m.key));
        if (!selectedMistakes.length) return;

        QuizEngine.state.negativeMarking = false;
        QuizEngine.state.timerMode = 'stopwatch';
        QuizEngine.startQuiz(selectedMistakes.map(q => ({
            question: q.question,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            userAnswer: null
        })), 0, {
            trackProgress: true,
            topic: 'Selected Mistakes Revision',
            sourceName: `Mistake Practice (${selectedMistakes.length} Qs)`
        });
    }

    function stripHtmlForAi(text) {
        if (!text || typeof text !== 'string') return '';
        let t = text.replace(/<span class="copy-num">([^<]+)<\/span>\s*<span class="copy-den">([^<]+)<\/span>/gi, '$1/$2');
        t = t.replace(/<span class="num">([^<]+)<\/span>\s*<span class="den">([^<]+)<\/span>/gi, '$1/$2');
        t = t.replace(/<[^>]+>/g, ' ');
        return t.replace(/\s+/g, ' ').trim();
    }

    function renderCleanQuestion(text) {
        if (!text || typeof text !== 'string') return '';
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
    }

    function detectSubject(topic = '') {
        const t = (topic || '').toLowerCase();
        if (t.startsWith('maths') || t.includes('maths')) return 'Maths';
        if (t.startsWith('reasoning') || t.includes('reasoning')) return 'Reasoning';
        if (t.startsWith('gk') || t.startsWith('gs') || t.includes('gk') || t.includes('general awareness') || t.includes('general studies')) return 'GK/GS';
        if (t.startsWith('english') || t.includes('english')) return 'English';

        const reasoningKeywords = ['calendar', 'clock', 'coding', 'decoding', 'syllogism', 'blood', 'relation', 'direction', 'analogy', 'series', 'dice', 'cube', 'mirror', 'paper', 'seating', 'venn', 'matrix', 'puzzle', 'classification', 'order and ranking', 'ranking'];
        if (reasoningKeywords.some(k => t.includes(k))) return 'Reasoning';

        const gkKeywords = ['history', 'polity', 'geography', 'biology', 'chemistry', 'physics', 'economics', 'static_gk', 'static gk', 'current affairs', 'monument', 'dance', 'festival', 'constitution', 'amendment', 'mughal', 'vedic', 'indus'];
        if (gkKeywords.some(k => t.includes(k))) return 'GK/GS';

        const englishKeywords = ['vocab', 'grammar', 'comprehension', 'synonym', 'antonym', 'idiom', 'phrase', 'cloze', 'error spotting', 'one word', 'spelling', 'active passive', 'narration'];
        if (englishKeywords.some(k => t.includes(k))) return 'English';

        const mathsKeywords = ['percentage', 'ratio', 'proportion', 'profit', 'loss', 'discount', 'simple interest', 'compound interest', 'time and work', 'pipe', 'cistern', 'speed', 'distance', 'train', 'boat', 'stream', 'average', 'mixture', 'alligation', 'algebra', 'trigonometry', 'height', 'geometry', 'mensuration', 'number system', 'hcf', 'lcm', 'simplification', 'coordinate', 'partnership', 'data interpretation', 'si & ci', 'si and ci'];
        if (mathsKeywords.some(k => t.includes(k))) return 'Maths';

        return 'Maths';
    }

    function extractCleanTopic(topic = '') {
        if (!topic) return 'General';
        return topic.replace(/^(Maths|Reasoning|GK\/GS|English|History|Polity|Geography|Biology|Chemistry|Physics|Economics|Static_GK)\s*[—-]\s*/i, '').trim() || topic;
    }

    function assignMistakeTag(encodedKey, tag) {
        const key = decodeURIComponent(encodedKey);
        const newTag = tag ? tag : null;
        ProgressStore.setMistakeTag(key, newTag);

        // Update tag in memory
        const m = currentVisibleMistakes.find(x => x.key === key);
        if (m) m.mistakeTag = newTag;

        // Re-render to update counts and filtered cards
        renderNotebook();
    }

    function renderMistakeTagPill(key, tag) {
        const encodedKey = encodeURIComponent(key);
        return `
            <select class="mistake-card-tag-select ${tag ? 'tagged-' + tag : 'untagged'}" 
                    title="Mistake Type - click to change"
                    onchange="ProgressDashboard.assignMistakeTag('${encodedKey}', this.value)">
                <option value="" ${!tag ? 'selected' : ''}>${tag ? '⚪ Untag' : '+ Tag'}</option>
                <option value="reading" ${tag === 'reading' ? 'selected' : ''}>📖 Reading</option>
                <option value="calc" ${tag === 'calc' ? 'selected' : ''}>✍️ Calc Slip</option>
                <option value="concept" ${tag === 'concept' ? 'selected' : ''}>🧠 Concept</option>
                <option value="trap" ${tag === 'trap' ? 'selected' : ''}>🪤 Trap</option>
                <option value="panic" ${tag === 'panic' ? 'selected' : ''}>⏱️ Panic</option>
            </select>
        `;
    }

    function filterByTagFromPanel(tag) {
        const tagSelect = byId('notebook-mistake-tag');
        if (!tagSelect) return;
        if (tagSelect.value === tag) {
            tagSelect.value = 'all';
        } else {
            tagSelect.value = tag;
        }
        renderNotebook();
    }

    function filterByTopicFromPanel(topicName) {
        const topicSelect = byId('notebook-topic');
        if (!topicSelect) return;
        if (topicSelect.value.toLowerCase() === topicName.toLowerCase()) {
            topicSelect.value = 'all';
        } else {
            const match = [...topicSelect.options].find(o => o.value.toLowerCase() === topicName.toLowerCase());
            if (match) topicSelect.value = match.value;
            else topicSelect.value = topicName;
        }
        renderNotebook();
    }

    function setSubjectFilter(subject) {
        const subSelect = byId('notebook-subject-select');
        if (subSelect) subSelect.value = subject;
        document.querySelectorAll('#notebook-subject-pills .sub-pill').forEach(btn => {
            if (btn.dataset.subject.toLowerCase() === subject.toLowerCase()) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
        const topicSelect = byId('notebook-topic');
        if (topicSelect) topicSelect.value = 'all';
        renderNotebook();
    }

    async function renderNotebook() {
        const listEl = byId('notebook-list');
        const emptyEl = byId('notebook-empty');
        const toolbarEl = byId('notebook-selection-toolbar');

        // Show shimmer skeleton while loading
        if (listEl && listEl.children.length === 0) {
            emptyEl.style.display = 'none';
            if (toolbarEl) toolbarEl.style.display = 'none';
            listEl.innerHTML = `
                <div class="skeleton-mistake-card"><div class="skeleton-shimmer"></div></div>
                <div class="skeleton-mistake-card"><div class="skeleton-shimmer"></div></div>
                <div class="skeleton-mistake-card"><div class="skeleton-shimmer"></div></div>
            `;
        }

        const rawMistakes = await ProgressStore.getMistakes({ topic: 'all' });
        const mistakes = rawMistakes.filter(isMistakeNotebookEligible);

        mistakes.forEach(m => {
            m.subject = detectSubject(m.topic);
            m.cleanTopic = extractCleanTopic(m.topic);
        });

        // Current filter values
        const currentSub = byId('notebook-subject-select')?.value || 'all';
        const currentTopic = byId('notebook-topic')?.value || 'all';
        const currentTagFilter = byId('notebook-mistake-tag')?.value || 'all';

        // Sync subject pills
        document.querySelectorAll('#notebook-subject-pills .sub-pill').forEach(btn => {
            if (btn.dataset.subject.toLowerCase() === currentSub.toLowerCase()) {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });

        // 1. Subject filtered subset (for topic dropdown & diagnostics panel)
        const subjectMistakes = currentSub === 'all' ? mistakes : mistakes.filter(m => m.subject === currentSub);

        // Update Diagnostics Total Badge
        const totalBadgeEl = byId('analytics-total-badge');
        if (totalBadgeEl) {
            totalBadgeEl.textContent = `${subjectMistakes.length} Mistake${subjectMistakes.length !== 1 ? 's' : ''}`;
        }

        // Count tags for diagnostics
        const tagCounts = { reading: 0, calc: 0, concept: 0, trap: 0, panic: 0 };
        subjectMistakes.forEach(m => {
            if (m.mistakeTag && tagCounts[m.mistakeTag] !== undefined) {
                tagCounts[m.mistakeTag]++;
            }
        });

        const elR = byId('diag-count-reading'); if (elR) elR.textContent = tagCounts.reading;
        const elC = byId('diag-count-calc'); if (elC) elC.textContent = tagCounts.calc;
        const elK = byId('diag-count-concept'); if (elK) elK.textContent = tagCounts.concept;
        const elT = byId('diag-count-trap'); if (elT) elT.textContent = tagCounts.trap;
        const elP = byId('diag-count-panic'); if (elP) elP.textContent = tagCounts.panic;

        // Highlight active tag chip in panel if filter active
        document.querySelectorAll('.diag-chip').forEach(chip => {
            const cTag = chip.dataset.tag;
            if (currentTagFilter === cTag) chip.classList.add('active');
            else chip.classList.remove('active');
        });

        // Topic breakdown counts for current subject
        const topicCounts = {};
        subjectMistakes.forEach(m => {
            const top = m.cleanTopic || 'General';
            topicCounts[top] = (topicCounts[top] || 0) + 1;
        });
        const sortedTopics = Object.entries(topicCounts).sort((a, b) => b[1] - a[1]);

        // Render topic breakdown pills in top panel
        const topicChipsEl = byId('analytics-topic-chips');
        if (topicChipsEl) {
            if (!sortedTopics.length) {
                topicChipsEl.innerHTML = '<span style="color:var(--text-secondary);font-size:0.82rem;">No mistakes in this subject! 🎉</span>';
            } else {
                topicChipsEl.innerHTML = sortedTopics.map(([topName, cnt]) => {
                    const isTopActive = (currentTopic !== 'all' && currentTopic.toLowerCase() === topName.toLowerCase());
                    return `
                    <button type="button" class="topic-diag-pill ${isTopActive ? 'active' : ''}" onclick="ProgressDashboard.filterByTopicFromPanel('${escapeHtml(topName)}')">
                        <span>${escapeHtml(topName)}</span>
                        <span class="pill-cnt">${cnt}</span>
                    </button>`;
                }).join('');
            }
        }

        // Populate #notebook-topic select with counts
        const topicSelect = byId('notebook-topic');
        if (topicSelect) {
            let optionsHtml = `<option value="all">All topics (${subjectMistakes.length})</option>`;
            sortedTopics.forEach(([topName, cnt]) => {
                optionsHtml += `<option value="${escapeHtml(topName)}">${escapeHtml(topName)} (${cnt})</option>`;
            });
            topicSelect.innerHTML = optionsHtml;
            if (currentTopic && [...topicSelect.options].some(o => o.value === currentTopic)) {
                topicSelect.value = currentTopic;
            } else {
                topicSelect.value = 'all';
            }
        }

        // 2. Filter visible mistakes
        let visibleMistakes = subjectMistakes;
        if (topicSelect && topicSelect.value !== 'all') {
            const selTop = topicSelect.value.toLowerCase();
            visibleMistakes = visibleMistakes.filter(m => (m.cleanTopic || '').toLowerCase() === selTop || (m.topic || '').toLowerCase().includes(selTop));
        }

        if (currentTagFilter !== 'all') {
            if (currentTagFilter === 'untagged') {
                visibleMistakes = visibleMistakes.filter(m => !m.mistakeTag);
            } else {
                visibleMistakes = visibleMistakes.filter(m => m.mistakeTag === currentTagFilter);
            }
        }

        currentVisibleMistakes = visibleMistakes;

        // Keep only selected keys that are in visible mistakes
        const visibleKeySet = new Set(visibleMistakes.map(m => m.key));
        for (const k of selectedMistakeKeys) {
            if (!visibleKeySet.has(k)) selectedMistakeKeys.delete(k);
        }

        emptyEl.style.display = visibleMistakes.length ? 'none' : 'block';
        if (toolbarEl) {
            toolbarEl.style.display = visibleMistakes.length ? 'flex' : 'none';
        }
        const visibleCountEl = byId('visible-mistakes-count');
        if (visibleCountEl) visibleCountEl.textContent = visibleMistakes.length;

        listEl.innerHTML = visibleMistakes.map((q, i) => {
            const isHighPriority = q.timesWrong >= 2;
            const priorityBadge = isHighPriority ? '<span class="mistake-badge priority-high">High Priority</span>' : '<span class="mistake-badge priority-mid">Review Needed</span>';
            const topicLabel = q.topic ? `#${q.topic}` : '#Practice';
            const isSelected = selectedMistakeKeys.has(q.key);
            const tag = q.mistakeTag;

            return `
            <div class="modern-mistake-card ${isSelected ? 'card-selected' : ''}" id="mistake-card-${i}">
                <div class="mistake-card-top">
                    <div class="mistake-header-left">
                        <label class="mistake-select-label" title="Select question for retest">
                            <input type="checkbox" class="mistake-select-cb" data-key="${encodeURIComponent(q.key)}" ${isSelected ? 'checked' : ''} onchange="ProgressDashboard.toggleMistakeSelect('${encodeURIComponent(q.key)}', this.checked)">
                            <span class="custom-cb-box"></span>
                        </label>
                        <span class="mistake-q-badge"><i class="ph-fill ph-x-circle"></i> Q${i + 1}</span>
                        <span class="mistake-topic-tag">${escapeHtml(topicLabel)}</span>
                        ${priorityBadge}
                    </div>
                    <div class="mistake-top-actions">
                        ${renderMistakeTagPill(q.key, tag)}
                        <button class="ai-trick-btn" onclick="ProgressDashboard.showAiTrick(this, '${encodeURIComponent(q.question)}', '${encodeURIComponent(q.correctAnswer)}', '${encodeURIComponent(q.topic || '')}')">
                            <i class="ph-fill ph-lightning"></i> Trick
                        </button>
                        <button class="practice-pill-btn" onclick="ProgressDashboard.practiceSingleMistake('${encodeURIComponent(q.key)}')">
                            <i class="ph-bold ph-arrows-clockwise"></i> Practice
                        </button>
                        <button class="mistake-delete-btn" title="Delete entry permanently" onclick="ProgressDashboard.deleteSingleMistake('${encodeURIComponent(q.key)}')">
                            <i class="ph-bold ph-trash"></i>
                        </button>
                    </div>
                </div>
                <div class="mistake-question-content">
                    <div class="mistake-question-text">${renderCleanQuestion(q.question)}</div>
                </div>
                <div class="ai-trick-container" style="display: none;"></div>
                <div class="mistake-footer">
                    <div class="mistake-stat-chips">
                        <span class="chip-wrong"><i class="ph-bold ph-x"></i> Failed: ${q.timesWrong}x</span>
                        <span class="chip-skipped"><i class="ph-bold ph-skip-forward"></i> Skipped: ${q.timesSkipped}x</span>
                        <span class="chip-seen"><i class="ph-bold ph-eye"></i> Seen: ${q.timesSeen}x</span>
                    </div>
                    <div class="mistake-correct-answer">
                        <span>Correct Answer:</span>
                        <strong>${renderCleanQuestion(q.correctAnswer)}</strong>
                    </div>
                </div>
            </div>`;
        }).join('');

        updateSelectionUI();
    }

    async function showAiTrick(btn, qTextEnc, ansEnc, topicEnc) {
        const card = btn.closest('.modern-mistake-card');
        const container = card?.querySelector('.ai-trick-container');
        if (!container) return;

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
                <span>Analyzing question with AI coach & generating 10-second shortcut...</span>
            </div>
        `;

        try {
            const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.hostname.startsWith('192.168.') || window.location.hostname.startsWith('10.') || window.location.hostname.startsWith('172.') || window.location.hostname.endsWith('.local');
            const localHost = window.location.hostname || 'localhost';
            const apiUrl = isLocal ? `http://${localHost}:8000/api/ai/shortcut-trick` : 'https://mock-test-backend-crqm.onrender.com/api/ai/shortcut-trick';
            const res = await fetch(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    question: stripHtmlForAi(decodeURIComponent(qTextEnc)),
                    correct_answer: stripHtmlForAi(decodeURIComponent(ansEnc)),
                    topic: decodeURIComponent(topicEnc)
                })
            });

            if (!res.ok) throw new Error('API Error');
            const data = await res.json();

            container.innerHTML = `
                <div class="ai-trick-card">
                    <div class="ai-trick-head">
                        <div class="ai-trick-title"><i class="ph-fill ph-lightning text-orange"></i> ${escapeHtml(data.trick_title)}</div>
                        <span class="ai-target-time-badge"><i class="ph-bold ph-timer"></i> Target: &le; ${data.target_time_seconds}s</span>
                    </div>
                    <div class="ai-trick-body">
                        <div class="ai-step-box">
                            <strong>⚡ Topper's Step-by-Step Trick:</strong>
                            <p>${escapeHtml(data.topper_shortcut)}</p>
                        </div>
                        ${data.traditional_vs_shortcut ? `
                        <div class="ai-comparison-box">
                            <strong>🐢 Why Long Method Fails vs Shortcut:</strong>
                            <p>${escapeHtml(data.traditional_vs_shortcut)}</p>
                        </div>` : ''}
                        <div class="ai-takeaway-box">
                            <strong>💡 Golden Rule / AIR 1 Takeaway:</strong>
                            <p>${escapeHtml(data.key_takeaway)}</p>
                        </div>
                    </div>
                </div>
            `;
        } catch (e) {
            container.innerHTML = `
                <div class="ai-trick-card error">
                    <div class="ai-trick-title"><i class="ph-fill ph-warning-circle text-red"></i> Smart Mental Math Strategy</div>
                    <p style="font-size: 0.85rem; margin-top: 0.35rem;">Check the unit digits and use options elimination to reach the answer in under 15 seconds without manual calculation.</p>
                </div>
            `;
        }
    }

    async function practiceSingleMistake(encodedKey) {
        const key = decodeURIComponent(encodedKey);
        const rawMistakes = await ProgressStore.getMistakes({ topic: 'all', activeOnly: false });
        const mistakes = rawMistakes.filter(isMistakeNotebookEligible);
        const mistake = mistakes.find(m => m.key === key);
        if (!mistake) return;

        QuizEngine.state.negativeMarking = false;
        QuizEngine.state.timerMode = 'stopwatch';
        QuizEngine.startQuiz([{
            question: mistake.question,
            options: mistake.options || [],
            correctAnswer: mistake.correctAnswer,
            userAnswer: null
        }], 0, {
            trackProgress: true,
            topic: mistake.topic || 'Targeted Practice',
            sourceName: 'Mistake Drill'
        });
    }

    async function deleteSingleMistake(keyEnc) {
        const key = decodeURIComponent(keyEnc);
        if (!key) return;

        if (!confirm('Are you sure you want to delete this question from your Mistake Notebook? It will be permanently removed from the database.')) {
            return;
        }

        try {
            selectedMistakeKeys.delete(key);
            if (typeof ProgressStore !== 'undefined' && ProgressStore.deleteMistake) {
                await ProgressStore.deleteMistake(key);
            }
            await renderNotebook();
            if (typeof refreshHomeStats === 'function') {
                await refreshHomeStats();
            }
        } catch (err) {
            console.error('Failed to delete mistake:', err);
        }
    }

    async function startRetest() {
        let questions = currentVisibleMistakes;
        if (!questions.length) return;
        questions = [...questions].sort(() => Math.random() - 0.5);
        const count = byId('retest-count')?.value || '10';
        if (count !== 'all') questions = questions.slice(0, Number(count));
        QuizEngine.state.negativeMarking = false;
        QuizEngine.state.timerMode = 'stopwatch';
        QuizEngine.startQuiz(questions.map(q => ({
            question: q.question,
            options: q.options || [],
            correctAnswer: q.correctAnswer,
            userAnswer: null
        })), 0, {
            trackProgress: true,
            topic: byId('notebook-topic')?.value === 'all' ? 'Mistake Revision' : byId('notebook-topic')?.value,
            sourceName: 'Mistake Notebook Retest'
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        byId('notebook-subject-select')?.addEventListener('change', (e) => setSubjectFilter(e.target.value));
        byId('notebook-topic')?.addEventListener('change', renderNotebook);
        byId('notebook-mistake-tag')?.addEventListener('change', renderNotebook);
        byId('start-retest-btn')?.addEventListener('click', startRetest);
        byId('select-all-mistakes-cb')?.addEventListener('change', (e) => toggleSelectAll(e.target.checked));
        byId('practice-selected-btn')?.addEventListener('click', practiceSelectedMistakes);

        document.querySelectorAll('#notebook-subject-pills .sub-pill').forEach(btn => {
            btn.addEventListener('click', () => {
                setSubjectFilter(btn.dataset.subject);
            });
        });
    });

    return {
        open,
        openTest,
        deleteSingleTest,
        openNotebook,
        renderDashboard,
        setTimeframe,
        shiftPeriod,
        resetPeriod,
        setPeriodFromInput,
        setCompareMode,
        setCompareCustom,
        setAnalyticsTopic,
        toggleShowAllHistory,
        showChartTooltip,
        hideChartTooltip,
        renderNotebook,
        practiceSingleMistake,
        deleteSingleMistake,
        showAiTrick,
        updateNavActive,
        toggleMistakeSelect,
        toggleSelectAll,
        practiceSelectedMistakes,
        assignMistakeTag,
        filterByTagFromPanel,
        filterByTopicFromPanel,
        setSubjectFilter,
        isMistakeEligible: isMistakeNotebookEligible
    };
})();
