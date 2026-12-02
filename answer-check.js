/* Explicit answer formats only. Unrecognized symbolic/open answers need review. */
(function (root) {
  'use strict';
  function normal(value, caseSensitive = false) {
    var text = value.normalize('NFKC').replace(/−/g, '-').replace(/\s+/g, '');
    return caseSensitive ? text : text.toLowerCase();
  }
  function sameKey(value, key, caseSensitive) {
    // Only a keyed phrase can allow words to change case around a variable.
    if (caseSensitive && /[A-Za-z]{2,}\s+[A-Za-z]{2,}/.test(key)) {
      var foldWords = function(text) { return text.replace(/[A-Za-z]{2,}/g, function(word){return word.toLowerCase();}); };
      value = foldWords(value.normalize('NFKC')); key = foldWords(key.normalize('NFKC'));
    }
    return normal(value, caseSensitive) === normal(key, caseSensitive);
  }
  function symbolicKey(value) {
    var key = normal(value);
    if (/^(?:[a-z]|△[a-z]+|[+-]?(?:\d+(?:\.\d*)?|\.\d+)[a-z]+)$/.test(key)) return true;
    if (!/^[0-9a-z.,()+*/^=<>≤≥≠-]+$/.test(key) || !/[a-z]/.test(key)) return false;
    return /[+*^]/.test(key) || (/[-/=<>≤≥≠]/.test(key)
      && (/\d/.test(key) || /(?:^|[-/=<>≤≥≠])[a-z](?:[-/=<>≤≥≠]|$)/.test(key)));
  }
  function decimal(value) {
    var m=value.trim().match(/^([+-]?)(\d+(?:\.\d*)?|\.\d+)(?:e([+-]?\d+))?$/i);
    if (!m || Math.abs(Number(m[3] || 0))>308) throw new Error('Unsupported number');
    var digits=m[2].split('.'), scale=(digits[1] || '').length-Number(m[3] || 0);
    var n=BigInt((digits[0] || '0')+(digits[1] || ''))*(m[1]==='-'?-1n:1n);
    return scale>=0?{n:n,d:10n**BigInt(scale)}:{n:n*10n**BigInt(-scale),d:1n};
  }
  function numbers(value) {
    return value.normalize('NFKC').replace(/−/g, '-').split(',').map(function (item) {
      item=item.trim();
      var mixed=item.match(/^([+-]?)([0-9]+)[ \t]+([0-9]+)[ \t]*\/[ \t]*([0-9]+)$/);
      if (mixed) {
        var whole=BigInt(mixed[2]), numerator=BigInt(mixed[3]), denominator=BigInt(mixed[4]);
        if (numerator<=0n || numerator>=denominator) throw new Error('A mixed number needs a positive proper fraction');
        return {n:(whole*denominator+numerator)*(mixed[1]==='-'?-1n:1n),d:denominator};
      }
      var parts=item.split('/');
      if (parts.length>2) throw new Error('Unsupported number');
      var a=decimal(parts[0]),b=parts.length===2?decimal(parts[1]):{n:1n,d:1n};
      if (!b.n) throw new Error('Zero denominator');
      return {n:a.n*b.d*(b.n<0n?-1n:1n),d:a.d*(b.n<0n?-b.n:b.n)};
    });
  }
  function clockMinutes(value, allowMeridiem = true) {
    var text = value.normalize('NFKC').trim();
    var twelveHour = allowMeridiem && text.match(/^([0-9]{1,2})(?::([0-9]{2}))?[ \t]*([ap])\.?m\.?$/i);
    if (twelveHour) {
      var hour = Number(twelveHour[1]), minute = Number(twelveHour[2] || 0);
      if (hour < 1 || hour > 12 || minute > 59) return null;
      return (hour % 12 + (twelveHour[3].toLowerCase() === 'p' ? 12 : 0)) * 60 + minute;
    }
    var twentyFourHour = text.match(/^([0-9]{1,2}):([0-9]{2})$/)
      || text.match(/^([0-9]{2})([0-9]{2})(?:[ \t]+hours)?$/i);
    if (!twentyFourHour) return null;
    var hours = Number(twentyFourHour[1]), minutes = Number(twentyFourHour[2]);
    return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
  }
  function formText(value, keepSpaces = false) {
    var text=keepSpaces ? value.normalize('NFKC').replace(/−/g, '-').trim() : normal(value, true);
    for (var pair of [['\\(','\\)'],['$','$']]) {
      if (text.startsWith(pair[0]) && text.endsWith(pair[1])) return text.slice(pair[0].length,-pair[1].length);
    }
    return text;
  }
  function formFeedback(q, answer) {
    if (typeof answer !== 'string') return '';
    if (q.answerForm === 'clock-time-24h' && clockMinutes(answer) !== null && clockMinutes(answer, false) === null) return 'Use 24-hour time.';
    var text=formText(answer);
    if (q.answerForm==='decimal' && !/^[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)$/.test(text)) return 'Write your final answer as a decimal numeral rather than a fraction or expression.';
    if (q.answerForm==='standard-monomial' && !/^[+-]?(?:[0-9]+(?:\.[0-9]*)?)?[A-Za-z]+$/.test(text)) return 'Write the numerical coefficient first and omit multiplication signs between the coefficient and letters.';
    if (q.answerForm==='ordered-list') {
      try {
        var a=numbers(formText(answer, true).replace(/^\(|\)$/g,'')),b=numbers(q.answer);
        var equal=function(x,y){return x.n*y.d===y.n*x.d;};
        var compare=function(x,y){var d=x.n*y.d-y.n*x.d;return d<0n?-1:d>0n?1:0;};
        if (a.length===b.length && !a.every(function(x,i){return equal(x,b[i]);})) {
          a.sort(compare); b.sort(compare);
          if (a.every(function(x,i){return equal(x,b[i]);})) return 'Write the values in the order requested in the problem.';
        }
      } catch (_) {}
    }
    return '';
  }
  function enforceForm(q, answer, category) { return category==='correct' && formFeedback(q,answer) ? 'partial' : category; }
  // Public-site Oak material is available for display and local practice only.
  function isStaticPractice(q, bank) {
    return bank === 'oak' || q?.bank === 'oak' || q?.sourceId === 'oak'
      || (typeof q?.id === 'string' && q.id.startsWith('oak__'));
  }
  function isSelfReview(q) { return q?.responseType === 'self'; }
  function reviewRubric(q) {
    if (!isSelfReview(q) || typeof q.answerRubric !== 'string') return '';
    const rubric = q.answerRubric.trim();
    return [
      'Compare your answer and reasoning with the worked solution.',
      'Compare your result and reasoning with a worked solution.'
    ].includes(rubric) ? '' : rubric;
  }
  const staticPracticeMessage = 'This question uses local practice. You can check answers and open the solution here.';
  function gradingNotice(q) {
    if (typeof q.gradingNote === 'string' && q.gradingNote.trim()) return q.gradingNote;
    var source=q.gradingStatus==='disputed'?q:q.knowledgeGraph;
    return source && source.gradingStatus==='disputed'
      ? source.gradingNote || 'This problem is available for study without grading.' : null;
  }
  function classify(q, answer) {
    if (gradingNotice(q)!==null) return 'not_graded';
    if (isSelfReview(q)) return null;
    var kind = q.responseType || 'choice';
    var accepted = responses(q);
    if (kind === 'multiSelect') {
      if (!Array.isArray(answer)) return 'wrong';
      if (!answer.length) return null;
      if (new Set(answer).size !== answer.length || answer.some(function(id){return typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(q.choices || {}, id);})) return 'wrong';
      if (accepted.some(function(set){return same(answer,set);})) return 'correct';
      return accepted.some(function(set){return answer.length < set.length && answer.every(function(id){return set.indexOf(id)>=0;});}) ? 'partial' : 'wrong';
    }
    if (typeof answer !== 'string') return null;
    var monomial = kind === 'short' && q.answerForm === 'standard-monomial';
    var caseSensitive = kind === 'short' && (monomial || accepted.some(symbolicKey));
    if ((q.rejectedAnswers || []).some(function(x){return sameKey(answer, x, caseSensitive);})) return 'wrong';
    if (kind === 'choice') return accepted.indexOf(answer)>=0 ? 'correct' : 'wrong';
    if (kind === 'short') {
      if (q.answerForm === 'clock-time' || q.answerForm === 'clock-time-24h') {
        if (!answer.trim()) return null;
        var time = clockMinutes(answer);
        if (time === null || !accepted.some(function(key) { return clockMinutes(key) === time; })) return 'wrong';
        return enforceForm(q, answer, 'correct');
      }
      if (accepted.some(function(x){return sameKey(answer, x, caseSensitive);})) return enforceForm(q,answer,'correct');
      if (monomial) {
        var withoutSigns=formText(answer).replace(/\*|·|×|\\times|\\cdot/g,'');
        var forms = accepted.map(formText);
        if (forms.includes(withoutSigns)) return formFeedback(q,answer)?'partial':'correct';
        if (forms.some(function(key){return key.toLowerCase()===withoutSigns.toLowerCase();})) return 'wrong';
      }
      if (caseSensitive && accepted.some(function(x){return normal(x)===normal(answer);})) return 'wrong';
      return null;
    }
    if (kind !== 'numeric') return null;
    var rank={wrong:0, unresolved:1, partial:2, correct:3};
    return accepted.reduce(function(best,expected){
      var category=numericCategory(Object.assign({},q,{answer:expected}),answer);
      return rank[category || 'unresolved']>rank[best || 'unresolved'] ? category : best;
    }, accepted.length ? 'wrong' : null);
  }
  function numericCategory(q, answer) {
    var a,b;
    try { a=numbers(answer);b=numbers(q.answer); } catch (_) { return null; }
    var ordered = q.answerForm==='ordered-list';
    var exact = ordered && /^[+-]?[0-9]+(?:\s*,\s*[+-]?[0-9]+)*$/.test(q.answer.normalize('NFKC').replace(/−/g, '-').trim());
    var close = function(x,y) { var d=x.n*y.d-y.n*x.d; return exact ? d===0n : (d<0n?-d:d)*1000000000n<=x.d*y.d; };
    var compare = function(x,y) { var d=x.n*y.d-y.n*x.d; return d<0n?-1:d>0n?1:0; };
    if (q.unorderedAnswers || ordered) {
      var inOrder=a.length===b.length && a.every(function(x,i){return close(x,b[i]);});
      a.sort(compare); b.sort(compare);
      for (var value of a) {
        var i = b.findIndex(function(x){return close(value,x);});
        if (i < 0) return 'wrong';
        b.splice(i,1);
      }
      return b.length || (ordered && !inOrder) ? 'partial' : enforceForm(q,answer,'correct');
    }
    if (a.length < b.length) return a.every(function(x,i){return close(x,b[i]);}) ? 'partial' : null;
    if (a.length === b.length && a.every(function (x, i) { return close(x,b[i]); })) return enforceForm(q,answer,'correct');
    return 'wrong';
  }
  function responses(q) {
    if (Array.isArray(q.acceptedResponses)) return q.acceptedResponses;
    return [q.answer].concat(q.responseType==='short' ? q.acceptedAnswers || [] : []).filter(function(x){return typeof x==='string' && x.length;});
  }
  function same(a,b) {
    if (!Array.isArray(a) || !Array.isArray(b)) return a===b;
    if (a.length!==b.length) return false;
    var left=a.slice().sort(),right=b.slice().sort();
    return left.every(function(value,i){return value===right[i];});
  }
  function hasAnswer(value) { return Array.isArray(value) ? value.length>0 : typeof value==='string' && !!value.trim(); }
  function copy(value) { return Array.isArray(value) ? value.slice() : value; }
  function format(value) { return Array.isArray(value) ? value.join(', ') : value || ''; }
  function choiceIds(q) {
    var choices=q.choices || {};
    return Array.isArray(q.choiceOrder) ? q.choiceOrder.filter(function(id){return Object.prototype.hasOwnProperty.call(choices,id);}) : Object.keys(choices);
  }
  function check(q, answer) { var category=classify(q,answer);return category==='correct'?true:category==='wrong'?false:null; }
  root.MathPracticeAnswers = {check: check, classify: classify, formFeedback: formFeedback, enforceForm: enforceForm, gradingNotice: gradingNotice,
    isStaticPractice, isSelfReview, reviewRubric, staticPracticeMessage,
    responses:responses,same:same,hasAnswer:hasAnswer,copy:copy,format:format,choiceIds:choiceIds};
  if (typeof module !== 'undefined') module.exports = root.MathPracticeAnswers;
})(typeof window === 'undefined' ? globalThis : window);
