import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="grimoire-toaster"
      mobileOffset={{
        left: 12, right: 12,
        bottom: "calc(12px + var(--app-safe-area-bottom, env(safe-area-inset-bottom)) + max(0px, 100dvh - var(--app-vh, 100dvh) - var(--app-vh-top, 0px)))",
      }}
      {...props}
    />
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- toast est ré-exporté pour un import unique avec Toaster
export { Toaster, toast };
