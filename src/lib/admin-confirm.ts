// "Are you sure?" pop-ups for admin actions that affect real users.

export function confirmSuspend(name: string): boolean {
  return window.confirm(`Are you sure you want to suspend ${name}?`);
}

export function confirmRoleChange(name: string, from: string, to: string): boolean {
  const warning = to === "admin" ? "\n\nThis gives them admin access." : "";
  return window.confirm(`Are you sure you want to change ${name} from ${from} to ${to}?${warning}`);
}
