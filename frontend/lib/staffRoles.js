export const ROLE_LABELS = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  SUPPORT: "Customer Support",
  MENTOR: "Mentor",
  MENTEE: "Mentee",
};

export const isAdministrator = (role) => role === "SUPER_ADMIN" || role === "ADMIN";
export const isStaff = (role) => isAdministrator(role) || role === "SUPPORT";
export const staffHome = (role) => role === "SUPPORT" ? "/admin/support" : "/admin/dashboard";
