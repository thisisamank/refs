import { Tabs } from "@refs/design-system";
import { useNavigate } from "react-router";

export function RepoSettingsTabs({ repo, current }: { repo: string; current: "general" | "ci" }) {
  const navigate = useNavigate();
  return (
    <Tabs
      variant="segmented"
      className="self-start"
      value={current}
      onValueChange={(value) => navigate(value === "ci" ? `/${repo}/settings/ci` : `/${repo}/settings`)}
      tabs={[
        { value: "general", label: "General" },
        { value: "ci", label: "CI" },
      ]}
    />
  );
}
