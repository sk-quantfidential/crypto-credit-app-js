import { screenForPath } from '@/application/shell/screenRegister';
import { NotFound, ScreenPlaceholder } from '@/presentation/components/shell/ShellPages';

export default function Page() {
  const screen = screenForPath('/market-prices');
  return screen ? <ScreenPlaceholder {...screen} /> : <NotFound />;
}
