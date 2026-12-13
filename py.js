'use strict';

(() => {
  const { createEditor, createPlayer, createRunner, dot, normalizeTrace } = CodeVisualizer;
  const runner = createRunner();
  const player = createPlayer(dot);
  const editor = createEditor({
    onRun: run,
    onEdit: player.showEditor,
    onLanguageChange(language) {
      $('#py-java-note').classList.toggle('hidden', language !== 'java');
      if (!running) setStatus('');
      if (language === 'py') runner.preload();
      if (dot.isActive()) dot.idle();
    }
  });
  let running = false;

  async function run() {
    if (running) return;
    const input = editor.readInput();
    if (input.error) {
      setStatus('프로그래머스 모드 · solution 인자가 필요해요', 'bad', input.error);
      $('#py-stdin').focus();
      return;
    }
    const { language, code, stdin } = input;
    const fromEditor = document.activeElement === $('#py-code') || document.activeElement === $('#py-run');
    setStatus('');
    player.stop();
    running = true;
    $('#py-run').disabled = true;
    try {
      const result = await runner.run(language, code, stdin);
      if (result) {
        player.show(normalizeTrace(language, result), code, editor.highlight(code, language));
        const playback = $('#py-player');
        if (fromEditor && currentTab === 'py' && document.activeElement === document.body) {
          const fix = $('#py-fix-code');
          if (!fix.classList.contains('hidden')) fix.focus();
          else if (!playback.classList.contains('hidden')) playback.focus();
        }
      }
    } catch (error) {
      setStatus('실행 실패', 'bad', esc(error.message || error));
    } finally {
      running = false;
      $('#py-run').disabled = false;
    }
  }

  dot.init(player.refresh);
  player.init();
  editor.init();
  $('#py-java-note').classList.toggle('hidden', editor.language() !== 'java');
  $('#py-run').addEventListener('click', run);
  $('#py-stop').addEventListener('click', runner.stop);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && runner.canStop()) {
      event.preventDefault();
      runner.stop();
    }
  });
  setTimeout(() => { if (editor.language() === 'py') runner.preload(); }, 300);
})();
