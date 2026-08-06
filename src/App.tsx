import { ToastProvider } from "./components/ui/Toast";
import Shell from "./components/home/Shell";

export default function App() {
  return (
    <ToastProvider>
      <Shell />
    </ToastProvider>
  );
}