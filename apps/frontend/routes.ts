import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/dashboard.tsx"),
  route("llms.txt", "routes/llms-txt.ts"),
  route("oauth/authorize", "routes/oauth-authorize.tsx"),
  route("setup", "routes/setup.tsx"),
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  route("invite/:token", "routes/invite.tsx"),
  route("new", "routes/new.tsx"),
  route("tasks", "routes/tasks.tsx"),
  route("tasks/new", "routes/task-new.tsx"),
  route("tasks/labels", "routes/labels.tsx"),
  route("settings/tokens", "routes/tokens.tsx"),
  route("settings/members", "routes/members.tsx"),
  route(":repo/raw/*", "routes/repo-raw.ts"),
  route(":repo/last-commits/*", "routes/repo-last-commits.ts"),
  route(":repo", "routes/repo.tsx", [
    index("routes/repo-home.tsx"),
    route("tree/*", "routes/repo-tree.tsx"),
    route("blob/*", "routes/repo-blob.tsx"),
    route("commits/*", "routes/repo-commits.tsx"),
    route("tasks", "routes/repo-tasks.tsx"),
    route("tasks/:number", "routes/task.tsx"),
    route("settings", "routes/repo-settings.tsx"),
    route("fork", "routes/repo-fork.tsx"),
  ]),
] satisfies RouteConfig;
