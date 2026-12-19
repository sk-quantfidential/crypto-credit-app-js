import { MVP_SCREENS } from '@/application/shell/screenRegister';
import { ScreenPlaceholder } from '@/presentation/components/shell/ShellPages';

const screen = MVP_SCREENS[1];

export default function Page() {
  return <ScreenPlaceholder screenId={screen.screenId} name={screen.name} builtIn={screen.builtIn} />;
}
