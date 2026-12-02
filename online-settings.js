(function () {
  'use strict';
  if (!window.MathPracticeAgreement || !window.MathPracticeAgreement.accepted()) return;
  const $ = id => document.getElementById(id);
  const language = window.MathPracticeLanguage;
  window.MathPracticeAgreement.bindExperimentalSettings?.();
  if (language) language.register({
    'Provider API URL': '服务商 API 网址',
    'Use an OpenAI-compatible API that accepts requests from this website.': '请使用允许本网站发送请求的 OpenAI 兼容 API。',
    'Requests go directly to your provider under its data policy. This browser keeps your API key for this tab’s session. Test Connection sends a text-only sample and may use API credits.': '请求会直接发送给所选服务商，数据处理遵循其政策。浏览器仅在当前标签页的会话中保留 API 密钥。测试连接时只发送文字示例，可能消耗 API 额度。',
    'Fetch models': '获取模型列表',
    'ChatGPT account sign-in is forthcoming.': '网页版将支持使用 ChatGPT 账号登录。',
    'Service connection': '服务连接', 'Check connection': '检查连接',
    'Connection checks send no audio or practice data.': '检查连接时不会发送录音或练习数据。',
    'This preview can check the live service. To use it for practice, open the live website.': '此预览可检查正式网站的服务连接。要在练习中使用该服务，请打开正式网站。',
    'Online tutor settings could not load. Reload this page to try again.': '在线辅导设置加载失败。请重新加载本页面后重试。',
    'Enter the provider API URL.': '请输入服务商 API 网址。', 'Enter a valid HTTP or HTTPS URL.': '请输入有效的 HTTP 或 HTTPS 网址。',
    'Enter a model name.': '请输入模型名称。',
    'Settings saved. Test the connection before practicing.': '设置已保存。开始练习前，请测试连接。',
    'The connection did not pass the tutor test.': '此连接未通过辅导测试。',
    'Fetching models…': '正在获取模型列表…', 'Models loaded. Choose one or type a name.': '模型列表已加载。请选择或输入模型名称。',
    'No models returned. Type a model name.': '未返回模型列表。请输入模型名称。',
    'The request failed. Check the connection settings and try again.': '请求失败。请检查连接设置后重试。'
  });
  const api = window.MathPracticeOnline;
  const text = (node, value, state) => {
    if (language) language.bindText(node, value); else node.textContent = typeof value === 'function' ? value() : value;
    node.dataset.state = state || '';
  };
  const say = (id, value, state) => text($(id), value, state);
  const t = value => language ? language.t(value) : value;
  let working = false;
  let saved = '', passed = '', keyProvider = '';
  const formControls = [...$('inferenceForm').querySelectorAll('input, button')];
  const snapshot = () => ({method: 'api', baseUrl: $('inferenceBases').value.trim(), apiKey: $('inferenceKey').value,
    model: $('inferenceModel').value.trim()});
  const identity = value => JSON.stringify(value || snapshot());
  const safeMessage = error => {
    let message = String(error && error.message || error || 'The request failed. Check the connection settings and try again.');
    const secret = $('inferenceKey').value;
    if (secret) message = message.split(secret).join('[redacted]');
    return message;
  };
  const busy = value => {
    working = value;
    for (const node of formControls) node.disabled = value;
    $('inferenceForm').setAttribute('aria-busy', String(value));
  };
  function notify() {
    if (window.parent !== window) window.parent.postMessage({type: 'math-practice-settings-updated'}, window.location.origin);
  }
  const services = window.MathPracticeServices;
  const preview = window.MATH_PRACTICE_HOSTED?.servicePreview;
  const serviceBadges = {
    unchecked: ['Not checked'], checking: ['Checking...'], reachable: ['Reachable', 'ok'],
    partial: ['Partially available', 'warning'], unavailable: ['Unavailable', 'error'],
    unverified: ['Could not verify', 'warning'], unconfigured: ['Not configured']
  };
  let checkedOnOpen = false;
  const serviceCheckButton = $('checkService');
  function renderService() {
    const {state, canCheck} = services.bundleStatus();
    const checking = state === 'checking';
    serviceCheckButton.disabled = !canCheck || checking;
    serviceCheckButton.setAttribute('aria-busy', String(checking));
    const [label, tone] = serviceBadges[state];
    say('serviceBadge', label, tone);
  }
  function checkService() {
    if ($('servicePanel').hidden || $('serviceConnections').hidden || !services.bundleStatus().canCheck) return;
    return services.checkBundle().then(renderService);
  }
  if (services) {
    if (preview) $('previewLiveSettings').href = preview.liveSettingsURL;
    serviceCheckButton.addEventListener('click', checkService);
    function checkWhenVisible() {
      renderService();
      const enabled = window.MathPracticeAgreement.experimentalEnabled();
      if (!enabled) checkedOnOpen = false;
      if ($('servicePanel').hidden || $('serviceConnections').hidden) return;
      const {state, canCheck} = services.bundleStatus();
      if (!canCheck || (state !== 'checking' && (!enabled || checkedOnOpen))) return;
      checkedOnOpen = enabled;
      checkService();
    }
    window.addEventListener('math-practice-services-change', renderService);
    window.addEventListener('pageshow', checkWhenVisible);
    window.addEventListener('math-practice-settings-tab', checkWhenVisible);
    window.addEventListener(window.MathPracticeAgreement.experimentalEvent, checkWhenVisible);
    checkWhenVisible();
  }
  function edited(event) {
    if (working) return;
    passed = '';
    if (event.target.id === 'inferenceKey') keyProvider = '';
    if (event.target.id === 'inferenceBases' && keyProvider && !api.sameProvider(keyProvider, snapshot().baseUrl)) {
      $('inferenceKey').value = '';
      keyProvider = '';
    }
    if (event.target.id !== 'inferenceModel') {
      $('inferenceModelNames').replaceChildren();
      say('modelListStatus', '');
    }
    const {needsKey, message} = api.status();
    const keyNeeded = needsKey && api.sameProvider(api.getSettings().baseUrl, snapshot().baseUrl);
    keyPlaceholder(keyNeeded);
    if (identity() !== saved) say('inferenceResult', 'You have unsaved connection settings.');
    else say('inferenceResult', keyNeeded ? message : '', keyNeeded ? 'error' : '');
    for (const input of formControls) input.removeAttribute('aria-invalid');
  }
  function invalid(id, message) {
    $(id).setAttribute('aria-invalid', 'true');
    say('inferenceResult', message, 'error'); $(id).focus(); return false;
  }
  function validate(requireModel) {
    const value = snapshot();
    if (!value.baseUrl) return invalid('inferenceBases', 'Enter the provider API URL.');
    try { const parsed = new URL(value.baseUrl); if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error(); }
    catch (_) { return invalid('inferenceBases', 'Enter a valid HTTP or HTTPS URL.'); }
    if (requireModel && !value.model) return invalid('inferenceModel', 'Enter a model name.');
    return true;
  }
  function setModels(models) {
    const names = [...new Set((models || []).map(item => typeof item === 'string' ? item : item.id || item.model).filter(Boolean))];
    $('inferenceModelNames').replaceChildren(...names.map(name => { const option = document.createElement('option'); option.value = name; return option; }));
    return names.length;
  }
  async function fetchModels() {
    if (working || !validate(false)) return;
    busy(true); say('fetchModels', 'Fetching models…'); say('modelListStatus', '');
    try {
      const response = await api.models(snapshot(), {});
      const count = setModels(response.models);
      say('modelListStatus', count ? 'Models loaded. Choose one or type a name.' : 'No models returned. Type a model name.');
    } catch (error) { say('modelListStatus', safeMessage(error), 'error'); }
    finally { busy(false); say('fetchModels', 'Fetch models'); }
  }
  async function test() {
    if (working || !validate(true)) return;
    const value = snapshot(), current = identity(value);
    passed = ''; busy(true); say('testInference', 'Testing…'); say('inferenceResult', '');
    try {
      const response = await api.test(value, {});
      if (!response || response.ready !== true) throw new Error(response && response.message || t('The connection did not pass the tutor test.'));
      passed = current;
      say('inferenceResult', () => t('Text test passed.') + (current === saved ? '' : ' ' + t('These settings are not saved yet.')), 'ok');
    } catch (error) { say('inferenceResult', safeMessage(error), 'error'); $('inferenceResult').focus(); }
    finally { busy(false); say('testInference', 'Test Connection'); notify(); }
  }
  async function save(event) {
    event.preventDefault();
    if (working || !validate(true)) return;
    const value = snapshot(); busy(true); say('saveInference', 'Saving…');
    try {
      await api.saveSettings(value);
      saved = identity(value);
      keyProvider = value.apiKey ? value.baseUrl : '';
      notify();
      const {needsKey, message} = api.status();
      keyPlaceholder(needsKey);
      if (needsKey) say('inferenceResult', () => t('Settings saved.') + ' ' + t(message), 'error');
      else say('inferenceResult', passed === saved ? 'Settings saved. Text test passed.' : 'Settings saved. Test the connection before practicing.', 'ok');
    } catch (error) { say('inferenceResult', safeMessage(error), 'error'); $('inferenceResult').focus(); }
    finally { busy(false); say('saveInference', 'Save Settings'); }
  }
  $('inferenceForm').addEventListener('input', edited);
  $('inferenceForm').addEventListener('submit', save);
  $('testInference').addEventListener('click', test);
  $('fetchModels').addEventListener('click', fetchModels);
  function keyPlaceholder(required) {
    const input = $('inferenceKey'), placeholder = required ? '' : 'Optional';
    if (language) language.bindAttribute(input, 'placeholder', placeholder);
    else input.setAttribute('placeholder', placeholder);
  }
  function loadSettings() {
    const settings = api.getSettings();
    if ($('inferenceBases').value !== settings.baseUrl) {
      $('inferenceModelNames').replaceChildren();
      say('modelListStatus', '');
    }
    for (const [id, key] of [['inferenceBases', 'baseUrl'], ['inferenceKey', 'apiKey'], ['inferenceModel', 'model']]) {
      $(id).value = settings[key] || '';
    }
    const {ready, needsKey, message} = api.status();
    saved = identity();
    passed = ready ? saved : '';
    keyProvider = settings.apiKey ? settings.baseUrl : '';
    keyPlaceholder(needsKey);
    if (passed) say('inferenceResult', 'Text test passed.', 'ok');
    else say('inferenceResult', needsKey ? message : '', needsKey ? 'error' : '');
  }
  try {
    loadSettings();
    window.addEventListener('math-practice-online-change', () => {
      if (!working && identity() === saved) loadSettings();
    });
  } catch (_) { busy(true); say('inferenceResult', 'Online tutor settings could not load. Reload this page to try again.', 'error'); }
}());
