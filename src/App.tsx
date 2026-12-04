import { useApp } from './store';
import { Home } from './ui/Home';
import { Build } from './ui/Build';
import { Settings } from './ui/Settings';
import { Editor } from './ui/Editor';
import { Game } from './ui/Game';

export function App() {
  const view = useApp((s) => s.view);
  const hasPlan = useApp((s) => Boolean(s.plan));
  const hasEditor = useApp((s) => Boolean(s.editor));
  return (
    <>
      {view === 'build' && hasPlan ? <Build /> : view === 'diy' && hasEditor ? <Editor /> : view === 'game' ? <Game /> : <Home />}
      <Settings />
    </>
  );
}
