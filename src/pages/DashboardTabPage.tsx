import { Navigate, useParams } from 'react-router-dom';
import { getDefaultTabPath, getRoleConfig, getTabConfig } from '../data/rolesConfig';
import {
  GuardianAssignmentsPage,
  GuardianNoticesPage,
  GuardianResultsPage,
} from './roles/GuardianPages';
import {
  PrincipalAuditLogsPage,
  PrincipalClassesPage,
  PrincipalExamsPage,
  PrincipalMarksPage,
  PrincipalNoticesPage,
  PrincipalOverviewPage,
  PrincipalResultsPage,
  PrincipalSettingsPage,
  PrincipalStudentsPage,
  PrincipalTabulationPage,
  PrincipalTeachersPage,
} from './roles/PrincipalPages';
import {
  PrincipalStudentAttendancePage,
  PrincipalTeacherAttendancePage,
  TeacherMyAttendancePage,
  TeacherStudentAttendancePage,
} from './roles/AttendancePages';
import {
  PrincipalStudentFeesPage,
  PrincipalTeacherSalariesPage,
} from './roles/FinancePages';
import { MeritListPage } from './roles/MeritListPage';
import { PrincipalPasswordsPage } from './roles/PrincipalPasswordsPage';
import { PrincipalPromotionPage } from './roles/PrincipalPromotionPage';
import { PrincipalSecretariesPage } from './roles/PrincipalSecretariesPage';
import {
  StudentAssignmentsPage,
  StudentNoticesPage,
  StudentResultsPage,
} from './roles/StudentPages';
import {
  SuperAdminAuditLogsPage,
  SuperAdminInstitutionsPage,
  SuperAdminNoticesPage,
  SuperAdminOverviewPage,
  SuperAdminUsersPage,
} from './roles/SuperAdminPages';
import {
  TeacherAssignmentsPage,
  TeacherMarksEntryPage,
  TeacherNoticesPage,
  TeacherOverviewPage,
} from './roles/TeacherPages';

export function DashboardTabPage() {
  const { role: roleParam, tab: tabParam } = useParams<{ role: string; tab: string }>();

  const roleConfig = getRoleConfig(roleParam);
  if (!roleConfig) {
    return <Navigate to="/login" replace />;
  }

  const tabConfig = getTabConfig(roleConfig.id, tabParam);
  if (!tabConfig) {
    return <Navigate to={getDefaultTabPath(roleConfig.id)} replace />;
  }

  switch (`${roleConfig.id}/${tabConfig.slug}`) {
    // Super Admin (5)
    case 'super-admin/overview':
      return <SuperAdminOverviewPage />;
    case 'super-admin/institutions':
      return <SuperAdminInstitutionsPage />;
    case 'super-admin/users':
      return <SuperAdminUsersPage />;
    case 'super-admin/notices':
      return <SuperAdminNoticesPage />;
    case 'super-admin/audit-logs':
      return <SuperAdminAuditLogsPage />;

    // Principal (11)
    case 'principal/overview':
      return <PrincipalOverviewPage />;
    case 'principal/classes':
      return <PrincipalClassesPage />;
    case 'principal/teachers':
      return <PrincipalTeachersPage />;
    case 'principal/students':
      return <PrincipalStudentsPage />;
    case 'principal/exams':
      return <PrincipalExamsPage />;
    case 'principal/marks':
      return <PrincipalMarksPage />;
    case 'principal/results':
      return <PrincipalResultsPage />;
    case 'principal/tabulation':
      return <PrincipalTabulationPage />;
    case 'principal/merit-list':
      return <MeritListPage />;
    case 'principal/student-attendance':
      return <PrincipalStudentAttendancePage />;
    case 'principal/teacher-attendance':
      return <PrincipalTeacherAttendancePage />;
    case 'principal/student-fees':
      return <PrincipalStudentFeesPage />;
    case 'principal/teacher-salaries':
      return <PrincipalTeacherSalariesPage />;
    case 'principal/promotion':
      return <PrincipalPromotionPage />;
    case 'principal/notices':
      return <PrincipalNoticesPage />;
    case 'principal/passwords':
      return <PrincipalPasswordsPage />;
    case 'principal/secretaries':
      return <PrincipalSecretariesPage />;
    case 'principal/settings':
      return <PrincipalSettingsPage />;
    case 'principal/audit-logs':
      return <PrincipalAuditLogsPage />;

    // Teacher (6)
    case 'teacher/overview':
      return <TeacherOverviewPage />;
    case 'teacher/assignments':
      return <TeacherAssignmentsPage />;
    case 'teacher/marks':
      return <TeacherMarksEntryPage />;
    case 'teacher/student-attendance':
      return <TeacherStudentAttendancePage />;
    case 'teacher/teacher-attendance':
      return <TeacherMyAttendancePage />;
    case 'teacher/notices':
      return <TeacherNoticesPage />;

    // Student (3)
    case 'student/results':
      return <StudentResultsPage />;
    case 'student/assignments':
      return <StudentAssignmentsPage />;
    case 'student/notices':
      return <StudentNoticesPage />;

    // Guardian (3)
    case 'guardian/results':
      return <GuardianResultsPage />;
    case 'guardian/assignments':
      return <GuardianAssignmentsPage />;
    case 'guardian/notices':
      return <GuardianNoticesPage />;

    default:
      return <Navigate to={getDefaultTabPath(roleConfig.id)} replace />;
  }
}
