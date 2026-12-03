import { Tabs } from "../ui/navigation";
import { useNavigate } from "../provider";
import { PageHeader } from "./shell";

export function SettingsHeader({ current, description, showMembers, showSecrets = false }: { current: "tokens" | "members" | "secrets" | "agents"; description: string; showMembers: boolean; showSecrets?: boolean }) {
  const navigate = useNavigate();
  const tabs = [{ value: "tokens", label: "Access tokens" }, ...(showMembers ? [{ value: "members", label: "Members" }] : []), ...(showSecrets ? [{ value: "secrets", label: "CI secrets" }, { value: "agents", label: "Agents" }] : [])];
  if (tabs.length === 1) return <PageHeader title={tabs[0].label} description={description} />;
  return (
    <>
      <PageHeader title="Settings" description={description} />
      <Tabs variant="underline" className="mb-6" value={current} tabs={tabs} onValueChange={(value) => navigate(`/settings/${value}`)} />
    </>
  );
}
