/* First-visit acknowledgement, stored only in this browser. This is not an account or age check. */
(function () {
  'use strict';
  const version = '2026-11-23.1';
  const localServiceVersion = '2026-11-23.2';
  const hostedServiceVersion = '2026-11-23.3';
  const key = 'math-practice.agreement.v1';
  const experimentalKey = 'math-practice.experimental-agreement.v1';
  const legacyServicePreferences = 'math-practice.optional-services.preferences.v1';
  const recommendationHistory = 'math-practice.practice-recommendations.history.v1';
  const recommendationPause = 'math-practice.practice-recommendations.pause.v1';
  const experimentalEvent = 'math-practice-experimental-change';
  const defaultNotice = '2026-11-16';
  const current = new URL(window.location.href);
  const script = document.currentScript && document.currentScript.src;
  const base = new URL('.', script || current.href);
  const agreement = new URL('agreement.html', base);
  const release = script && new URL(script, base).searchParams.get('v');
  if (release) agreement.searchParams.set('v', release);
  const onAgreement = current.pathname === agreement.pathname;
  let hiddenState = null;

  function valid(raw, expectedVersion = version) {
    try {
      const value = JSON.parse(raw);
      return Boolean(value && value.version === expectedVersion && value.affirmative === true
        && typeof value.acceptedAt === 'string'
        && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value.acceptedAt)
        && new Date(value.acceptedAt).toISOString() === value.acceptedAt);
    } catch (_) { return false; }
  }
  function read(storageName) {
    try { return valid(window[storageName].getItem(key)); }
    catch (_) { return false; }
  }
  function accepted() {
    // A session record can carry an explicit acceptance across navigation when
    // the browser permits local reads but refuses local writes.
    return read('localStorage') || read('sessionStorage');
  }
  function accept() {
    const record = JSON.stringify({version, acceptedAt: new Date().toISOString(), affirmative: true});
    for (const storageName of ['localStorage', 'sessionStorage']) {
      try {
        const storage = window[storageName];
        storage.setItem(key, record);
        if (storage.getItem(key) === record) return true;
      } catch (_) { /* The next browser store may still be available. */ }
    }
    return false;
  }
  function noticeVersion() {
    let owner = window;
    try {
      if (window.top?.location.origin === current.origin) owner = window.top;
    } catch (_) { /* The iframe can still read its own configuration. */ }
    const value = (owner.MATH_PRACTICE_HOSTED?.services || window.MATH_PRACTICE_HOSTED?.services)?.noticeVersion;
    return typeof value === 'string' && value.trim() ? value.trim() : defaultNotice;
  }
  function storedGrant(notice, expectedVersion) {
    if (!accepted()) return '';
    try {
      const raw = window.localStorage.getItem(experimentalKey), value = JSON.parse(raw);
      return valid(raw, expectedVersion) && value.noticeVersion === notice && typeof value.grantId === 'string' && value.grantId ? raw : '';
    } catch (_) { return ''; }
  }
  function serviceVersion() { return window.MATH_PRACTICE_HOSTED ? hostedServiceVersion : localServiceVersion; }
  function experimentalGrant(notice = noticeVersion()) { return storedGrant(notice, serviceVersion()); }
  function priorGrant(notice) {
    return (window.MATH_PRACTICE_HOSTED && storedGrant(notice, localServiceVersion)) || storedGrant(notice, version);
  }
  function experimentalEnabled() { return Boolean(experimentalGrant()); }
  function dispatchExperimentalChange(target) {
    target.dispatchEvent(new target.Event(experimentalEvent));
  }
  function setExperimentalEnabled(enabled, notice = noticeVersion()) {
    if (typeof enabled !== 'boolean' || (enabled && !accepted())) return false;
    try {
      const storage = window.localStorage;
      if (enabled) {
        if (experimentalGrant(notice)) return true;
        const prior = priorGrant(notice);
        if (!prior) {
          storage.removeItem(recommendationHistory);
          storage.removeItem(recommendationPause);
        }
        const next = JSON.stringify({version: serviceVersion(), noticeVersion: notice, affirmative: true,
          acceptedAt: new Date().toISOString(), grantId: prior ? JSON.parse(prior).grantId : Math.random().toString(36)});
        storage.setItem(experimentalKey, next);
        if (storage.getItem(experimentalKey) !== next) return false;
      } else {
        // Open 2.2.1 tabs still check their independent speech and feedback preferences.
        for (const storageKey of [legacyServicePreferences, experimentalKey, recommendationHistory, recommendationPause]) {
          if (storage.getItem(storageKey) === null) continue;
          storage.removeItem(storageKey);
          if (storage.getItem(storageKey) !== null) return false;
        }
      }
    } catch (_) { return false; }
    dispatchExperimentalChange(window);
    try {
      if (window.top !== window && window.top.location.origin === current.origin) dispatchExperimentalChange(window.top);
    } catch (_) { /* Other origins do not share this choice. */ }
    return true;
  }
  function bindExperimentalSettings() {
    const review = document.getElementById('experimentalConsent');
    const turnOff = document.getElementById('experimentalTurnOff');
    const state = document.getElementById('experimentalConsentState');
    const notice = document.getElementById('experimentalConsentNotice');
    const readHelp = document.getElementById('serviceReadHelp');
    const withdrawal = document.getElementById('experimentalConsentWithdrawal');
    const result = document.getElementById('experimentalConsentResult');
    const connections = document.getElementById('serviceConnections');
    const previewNotice = document.getElementById('servicePreviewNotice');
    const preview = Boolean(window.MATH_PRACTICE_HOSTED?.servicePreview);
    const language = window.MathPracticeLanguage;
    const embedded = window.parent !== window;

    language.register({
      'What the service offers': '服务功能',
      'You can turn a spoken explanation into editable text, get feedback on confidence or frustration in your words, and get suggestions for your next question.': '你可以口述解题思路并编辑转写文字，了解自己的表述中流露出的信心或挫败感，还可以获得下一道练习题的推荐。',
      'How your data is used': '如何使用你的数据',
      'Ailleo processes your recording and original transcript when you use voice. Your practice activity and results guide recommendations. Collection for training our recommendation model is off.': '使用语音时，Ailleo 会处理录音和原始转写文字。你做过的题和作答结果会用于推荐练习。目前，我们没有收集这些数据来训练推荐模型。',
      'Your speech and feedback providers process recordings and transcripts under their own policies. The local launcher uses your practice activity and results for recommendations. Ailleo’s training data collection is off.': '你选择的语音转写和反馈服务会按各自的政策处理录音和转写文字。本地程序根据你做过的题和作答结果推荐练习。Ailleo 目前没有收集练习数据来训练推荐模型。',
      'To turn on the service, read the agreement and accept it at the end.': '如需开启服务，请阅读服务协议，并在文末确认同意。',
      'Read service agreement': '阅读服务协议',
      'Turn off service': '关闭服务',
      'Service off': '服务未开启', 'Service on': '服务已开启',
      'Local preview': '本地预览', 'Preview permission saved': '已保存预览授权',
      'This preview can check the live models. To use them for practice, open the live website.': '此预览可检查在线模型的状态。要在练习中使用模型，请打开正式网站。',
      'Open live settings': '打开正式网站的设置',
      'Clear preview permission': '清除预览授权',
      'Turning off the service clears this browser’s recommendation history.': '关闭服务后，此浏览器中用于推荐的练习记录将被清除。',
      'Recommendations now use Ailleo’s server. Please review the updated agreement.': '练习推荐现由 Ailleo 服务器处理，请阅读更新后的协议。',
      'Speech and sentiment connections': '语音转写和情绪反馈连接',
      'Your choice could not be saved. Allow site storage in your browser settings, then try again.': '无法保存你的选择。请在浏览器设置中允许此网站存储数据，然后重试。'
    });
    const reader = new URL(agreement.href);
    reader.searchParams.set('review', 'service');
    reader.searchParams.set('return', safeReturn(current.pathname + current.search + '#service'));
    review.href = reader.href;

    function render() {
      const enabled = experimentalEnabled();
      language.bindText(state, preview ? (enabled ? 'Preview permission saved' : 'Local preview') : (enabled ? 'Service on' : 'Service off'));
      if (previewNotice) previewNotice.hidden = !preview;
      if (preview) language.bindText(turnOff, 'Clear preview permission');
      state.dataset.state = enabled ? 'on' : 'off';
      const renewal = !enabled && window.MATH_PRACTICE_HOSTED && priorGrant(noticeVersion());
      language.bindText(notice, renewal ? 'Recommendations now use Ailleo’s server. Please review the updated agreement.' : '');
      review.classList.toggle('primary', !enabled);
      readHelp.hidden = enabled || preview;
      turnOff.hidden = !enabled;
      withdrawal.hidden = !enabled || preview;
      connections.hidden = !enabled && !window.MATH_PRACTICE_HOSTED;
    }
    turnOff.addEventListener('click', () => {
      if (!experimentalEnabled()) return;
      if (setExperimentalEnabled(false)) {
        language.bindText(result, '');
        result.dataset.state = '';
        review.focus();
      } else {
        language.bindText(result, 'Your choice could not be saved. Allow site storage in your browser settings, then try again.');
        result.dataset.state = 'error';
      }
    });
    function returnToPractice() {
      const targetOrigin = current.protocol === 'file:' ? '*' : current.origin;
      window.parent.postMessage('math-practice:close-settings', targetOrigin);
    }
    if (embedded) {
      document.querySelector('.back-link').addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        returnToPractice();
      });
      document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('dialog[open]')) {
          event.preventDefault();
          returnToPractice();
        }
      });
    }
    window.addEventListener(experimentalEvent, render);
    window.addEventListener('pageshow', render);
    render();
    if (document.referrer && current.hash === '#service') {
      const from = new URL(document.referrer);
      if (from.origin === agreement.origin && from.pathname === agreement.pathname && from.searchParams.get('review') === 'service') {
        review.focus();
      }
    }
  }
  function safeReturn(value) {
    if (typeof value !== 'string' || !value || /^[a-z][a-z\d+.-]*:/i.test(value)
        || value.startsWith('//') || /[\\\u0000-\u0020\u007f]/.test(value)) return 'index.html';
    try {
      const path = decodeURIComponent(value.split(/[?#]/, 1)[0]);
      if (/[\\\u0000-\u001f\u007f]/.test(path) || /(^|\/)\.\.(\/|$)/.test(path)) return 'index.html';
      const target = new URL(value, base);
      if (target.origin !== base.origin || target.protocol !== base.protocol
          || target.username || target.password
          || ![base.pathname, base.pathname + 'index.html', base.pathname + 'settings.html', base.pathname + 'online-settings.html'].includes(target.pathname)) return 'index.html';
      return (target.pathname === base.pathname ? './' : target.pathname.slice(base.pathname.length)) + target.search + target.hash;
    } catch (_) { return 'index.html'; }
  }
  function destination() {
    return safeReturn(new URL(window.location.href).searchParams.get('return'));
  }
  function hide() {
    const root = document.documentElement;
    if (!hiddenState) hiddenState = {hidden: root.hidden, inert: root.inert,
      display: root.style.getPropertyValue('display'), priority: root.style.getPropertyPriority('display')};
    root.hidden = true;
    root.inert = true;
    root.style.setProperty('display', 'none', 'important');
  }
  function reveal() {
    if (!hiddenState) return;
    const root = document.documentElement;
    root.hidden = hiddenState.hidden;
    root.inert = hiddenState.inert;
    if (hiddenState.display) root.style.setProperty('display', hiddenState.display, hiddenState.priority);
    else root.style.removeProperty('display');
    hiddenState = null;
  }
  function guard() {
    if (onAgreement) return;
    if (accepted()) { reveal(); return; }
    hide();
    const page = new URL(window.location.href);
    const target = new URL(agreement.href);
    target.searchParams.set('return', safeReturn(page.pathname + page.search + page.hash));
    window.location.replace(target.href);
  }
  window.MathPracticeAgreement = {version, accepted, accept, destination, noticeVersion, experimentalGrant, experimentalEnabled,
    setExperimentalEnabled, experimentalEvent, bindExperimentalSettings};
  guard();
  window.addEventListener('pageshow', guard);
  window.addEventListener('storage', event => {
    if (event.key === experimentalKey || event.key === key || event.key === null) dispatchExperimentalChange(window);
  });
}());
