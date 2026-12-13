'use strict';

(() => {
  const { createEditor, createPlayer, createRunner, dot, normalizeTrace } = CodeVisualizer;
  const runner = createRunner();
  const player = createPlayer(dot);
  const editor = createEditor({
    onRun: run,
    onEdit: player.showEditor,
    onLanguageChange(language) {
      if (language === 'py') runner.preload();
      if (dot.isActive()) dot.idle();
    }
  });
  let running = false;

  async function run() {
    if (running) return;
    const input = editor.readInput();
    if (input.error) {
      setStatus('solution 인자가 필요해요', 'bad');
      $('#py-viz').innerHTML = '<div class="errbox"><b>프로그래머스 모드</b><br>' + input.error + '</div>';
      return;
    }
    const { language, code, stdin } = input;
    player.stop();
    running = true;
    $('#py-run').disabled = true;
    try {
      const result = await runner.run(language, code, stdin);
      if (result) player.show(normalizeTrace(language, result), code, editor.highlight(code, language));
    } finally {
      running = false;
      $('#py-run').disabled = false;
    }
  }

  dot.init(player.refresh);
  player.init();
  editor.init();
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
