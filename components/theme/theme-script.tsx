import { buildThemeBootstrapScript } from "@/lib/theme";

interface ThemeScriptProps {
  scriptId: string;
  themeId: string | null | undefined;
}

export function ThemeScript({ scriptId, themeId }: ThemeScriptProps) {
  return (
    <script
      id={scriptId}
      dangerouslySetInnerHTML={{ __html: buildThemeBootstrapScript(themeId) }}
    />
  );
}
