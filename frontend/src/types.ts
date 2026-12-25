/** Privilege roles. Creative/team titles (e.g. Designer or Brand Manager) belong
 * in `designation`, so they never accidentally grant administrative access. */
export type UserRole = "CEO" | "HR" | "MANAGER" | "EMPLOYEE";
export interface CurrentUser {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  role: UserRole;
  departmentId: string | null;
  designation: string | null;
  workStartTime: string;
  workEndTime: string;
  dateOfBirth: string | null;
  managerId: string | null;
  passwordChangeRequired: boolean;
  emailReminders: boolean;
  phone: string | null;
  whatsappReminders: boolean;
}
