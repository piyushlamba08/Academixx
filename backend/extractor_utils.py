import re
import random
from typing import List


def parse_raw_questions(raw_text: str) -> List[dict]:
    lines = [l.strip() for l in raw_text.split("\n") if l.strip()]
    
    parsed_questions = []
    i = 0
    
    while i < len(lines):
        line = lines[i]
        
        # Question stem — starts with number + dot
        q_match = re.match(r'^\d+[\.\)]\s+(.+)', line)
        if not q_match:
            i += 1
            continue
        
        question_stem = q_match.group(1).strip()
        i += 1
        
        # Collect options (a), (b), (c), (d)
        options = {}
        while i < len(lines):
            opt_match = re.match(r'^\(([abcdABCD])\)\s*(.+)', lines[i])
            if opt_match:
                key = opt_match.group(1).lower()
                val = opt_match.group(2).strip()
                options[key] = val
                i += 1
            else:
                break
        
        # Collect answer line
        correct_answer = ""
        if i < len(lines):
            ans_match = re.match(r'^[Aa]nswer[:\s]+(.+)', lines[i])
            if ans_match:
                correct_answer = ans_match.group(1).strip()
                i += 1
        
        if len(options) == 4:
            opts_list = [options.get('a',''), options.get('b',''), options.get('c',''), options.get('d','')]
            
            # correctAnswer ko options mein match karo
            def _loose_norm(s: str) -> str:
                s = re.sub(r'(\d),(?=\d{3}\b)', r'\1', s.strip().lower())
                s = re.sub(r'(\d)\s*%', r'\1', s)
                s = re.sub(r'[₹$€]\s*', '', s)
                s = re.sub(r'\b(?:rs\.?|rupees|inr)\b', '', s)
                s = re.sub(r'\byears?\b|\byrs?\b', 'years', s)
                s = re.sub(r'\bmonths?\b|\bmos?\b', 'months', s)
                s = re.sub(r'\bdays?\b', 'days', s)
                s = re.sub(r'\bhours?\b|\bhrs?\b', 'hours', s)
                s = re.sub(r'\bminutes?\b|\bmins?\b', 'minutes', s)
                s = re.sub(r'\bseconds?\b|\bsecs?\b', 'seconds', s)
                s = re.sub(r'\bkmph\b|\bkm/h\b', 'km/h', s)
                return re.sub(r'\s+', ' ', s).strip()

            matched_answer = ""
            for opt in opts_list:
                if opt.strip().lower() == correct_answer.strip().lower():
                    matched_answer = opt
                    break

            if not matched_answer and correct_answer:
                target_norm = _loose_norm(correct_answer)
                for opt in opts_list:
                    if _loose_norm(opt) == target_norm:
                        matched_answer = opt
                        break

            # If still unmatched and answer is a bare number (e.g. "27") while exactly one option has that number (e.g. "27 years"), snap to it
            if not matched_answer and correct_answer and not re.search(r'[a-z]', target_norm):
                ans_nums = [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?', target_norm)]
                if ans_nums:
                    num_matches = []
                    for opt in opts_list:
                        opt_nums = [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?', _loose_norm(opt))]
                        if len(opt_nums) == len(ans_nums) and all(abs(a - b) < 1e-6 for a, b in zip(opt_nums, ans_nums)):
                            num_matches.append(opt)
                    if len(num_matches) == 1:
                        matched_answer = num_matches[0]

            if not matched_answer:
                matched_answer = correct_answer
            
            parsed_questions.append({
                "question": question_stem,
                "options": opts_list,
                "correctAnswer": matched_answer,
                "inputMode": "mcq"
            })
        
    random.shuffle(parsed_questions)
    return parsed_questions
