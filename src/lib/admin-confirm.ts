// "Are you sure?" pop-ups for admin actions that affect real users.

export function confirmSuspend(name: string): boolean {
  return window.confirm(`Are you sure you want to suspend ${name}?`);
}

export function confirmSuspendPartner(name: string): boolean {
  return window.confirm(
    `Are you sure you want to suspend ${name}?\n\nThey will lose partner access until you reinstate them.`
  );
}

export function confirmRejectPartner(name: string): boolean {
  return window.confirm(
    `Are you sure you want to reject ${name}?\n\nThey will move to the Suspended tab. You can reinstate them later.`
  );
}

export function confirmRoleChange(name: string, from: string, to: string): boolean {
  const warning = to === "admin" ? "\n\nThis gives them admin access." : "";
  return window.confirm(`Are you sure you want to change ${name} from ${from} to ${to}?${warning}`);
}

/**
 * Spread into useMutation for admin actions so a failure is never silent.
 * networkMode "always" makes an offline tap fail at once instead of being queued
 * and sent later without the admin knowing.
 */
export const adminActionFeedback = {
  networkMode: "always" as const,
  onError: (error: unknown) => {
    const status = (error as { response?: { status?: number } } | null)?.response?.status;
    let message = "That didn't work. Please try again.";
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      message = "You are offline. Check your connection and try again.";
    } else if (!status) {
      // It may have gone through, and repeating a suspend would undo it.
      message = "No reply from the server. Refresh the page to see if it worked before you try again.";
    } else if (status === 401) {
      message = "That didn't work. Please sign in again.";
    } else if (status === 403) {
      message = "That didn't work. You don't have permission to do this.";
    }
    window.alert(message);
  },
};
