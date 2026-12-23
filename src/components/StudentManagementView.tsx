import { Pencil, Plus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { getTodayISO } from '../data/seedData.ts';
import { computeStudentAttendanceStats } from '../services/insightEngine.ts';
import type { AttendanceMap, StudentRecord, UserRole } from '../types/classpulse.ts';

interface StudentManagementViewProps {
  students: StudentRecord[];
  attendance: AttendanceMap;
  role: UserRole;
  requireDeleteConfirmation: boolean;
  onAddStudent: (student: StudentRecord) => void;
  onUpdateStudent: (oldId: string, updated: StudentRecord) => void;
  onDeleteStudent: (id: string) => void;
  onToggleConsent: (id: string, consent: boolean) => void;
}

export function StudentManagementView({
  students,
  attendance,
  role,
  requireDeleteConfirmation,
  onAddStudent,
  onUpdateStudent,
  onDeleteStudent,
  onToggleConsent,
}: StudentManagementViewProps) {
  const [search, setSearch] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<StudentRecord | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [idInput, setIdInput] = useState('');
  const [sectionInput, setSectionInput] = useState('Section A');
  const [consentInput, setConsentInput] = useState(false);
  const [formError, setFormError] = useState('');

  const consentedCount = useMemo(
    () => students.filter((s) => s.biometricConsent).length,
    [students]
  );

  const sections = useMemo(
    () => Array.from(new Set(['Section A', 'Section B', ...students.map((s) => s.section)])).sort(),
    [students]
  );

  const suggestedId = useMemo(() => {
    const nums = students
      .map((s) => {
        const m = s.id.match(/(\d+)$/);
        return m ? parseInt(m[1], 10) : 0;
      })
      .filter((n) => !Number.isNaN(n));
    const next = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
    return `CP-2026-${String(next).padStart(3, '0')}`;
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => (sectionFilter === 'all' ? true : s.section === sectionFilter))
      .filter((s) => (q ? s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) : true))
      .sort((a, b) => a.id.localeCompare(b.id));
  }, [students, search, sectionFilter]);

  const openAddForm = () => {
    setEditingId(null);
    setNameInput('');
    setIdInput(suggestedId);
    setSectionInput('Section A');
    setConsentInput(false);
    setFormError('');
    setFormOpen(true);
  };

  const openEditForm = (student: StudentRecord) => {
    setEditingId(student.id);
    setNameInput(student.name);
    setIdInput(student.id);
    setSectionInput(student.section);
    setConsentInput(student.biometricConsent);
    setFormError('');
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const cleanId = idInput.trim().toUpperCase();
    const cleanSection = sectionInput.trim() || 'Section A';

    if (cleanName.length < 2) {
      setFormError('Please enter a valid student name (at least 2 characters).');
      return;
    }
    if (!cleanId) {
      setFormError('Please enter a unique Student ID.');
      return;
    }

    const duplicate = students.some((s) => s.id.toUpperCase() === cleanId && s.id !== editingId);
    if (duplicate) {
      setFormError(`Student ID "${cleanId}" is already registered.`);
      return;
    }

    if (editingId) {
      const existing = students.find((s) => s.id === editingId);
      onUpdateStudent(editingId, {
        id: cleanId,
        name: cleanName,
        section: cleanSection,
        registeredAt: existing?.registeredAt ?? getTodayISO(),
        biometricConsent: consentInput,
        consentUpdatedAt: getTodayISO(),
        consentNote: existing?.consentNote,
      });
    } else {
      onAddStudent({
        id: cleanId,
        name: cleanName,
        section: cleanSection,
        registeredAt: getTodayISO(),
        biometricConsent: consentInput,
        consentUpdatedAt: getTodayISO(),
      });
    }

    setFormOpen(false);
    setEditingId(null);
    setFormError('');
  };

  const handleRequestDelete = (student: StudentRecord) => {
    if (!requireDeleteConfirmation) {
      onDeleteStudent(student.id);
      return;
    }
    setDeleteCandidate(student);
  };

  return (
    <div className="space-y-6 animate-view-in">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-medium text-[#6D5BD0] mb-1">
            Minimal Local Roster · Name & ID Only
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F1B33]">
            Student Management
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Register, update, and manage student records stored exclusively in your browser.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex items-center gap-2 rounded-lg bg-[#6D5BD0] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B48C4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="h-4 w-4" />
          Register Student
        </button>
      </div>

      {/* Add / Edit Form Panel */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D8D1F8] bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#0F1B33]">
              {editingId ? 'Edit Student Record' : 'Register New Student'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Data minimization enabled: ClassPulse AI only stores name, student ID, section, and registration date locally—no photos, phone numbers, or personal addresses are collected.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Student Name</span>
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="e.g., Arjun Mehta"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
                required
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Student ID</span>
              <input
                type="text"
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                placeholder="CP-2026-019"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
                required
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-700">Section</span>
              <select
                value={sectionInput}
                onChange={(e) => setSectionInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
              >
                {sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
                <option value="Section C">Section C</option>
              </select>
            </label>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={consentInput}
              onChange={(e) => setConsentInput(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#6D5BD0] focus:ring-[#6D5BD0]"
            />
            <span>
              <strong className="text-[#0F1B33] block">Biometric Attendance Consent Granted</strong>
              Opt-in permission verified for local ephemeral recognition check. Unchecked students are strictly excluded from automated scan runs and marked manually.
            </span>
          </label>

          {formError && (
            <p className="text-xs font-medium text-red-700" role="alert">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F1B33] px-4 py-2 text-sm font-medium text-white hover:bg-[#172747] cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {editingId ? 'Save Changes' : 'Save Student'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name or ID..."
            aria-label="Search students"
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-[#0F1B33] focus:border-[#6D5BD0] focus:outline-none focus:ring-2 focus:ring-[#6D5BD0]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setSectionFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sectionFilter === 'all'
                ? 'bg-[#0F1B33] text-white'
                : 'text-slate-600 hover:text-[#0F1B33]'
            }`}
          >
            All ({students.length})
          </button>
          {Array.from(new Set(students.map((s) => s.section)))
            .sort()
            .map((sec) => {
              const count = students.filter((s) => s.section === sec).length;
              return (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSectionFilter(sec)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    sectionFilter === sec
                      ? 'bg-[#0F1B33] text-white'
                      : 'text-slate-600 hover:text-[#0F1B33]'
                  }`}
                >
                  {sec} ({count})
                </button>
              );
            })}
        </div>
      </div>

      {/* Inline Delete Confirmation */}
      {deleteCandidate && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm text-red-900">
            Remove <strong>{deleteCandidate.name}</strong> ({deleteCandidate.id}) and their attendance marks from local storage?
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDeleteCandidate(null)}
              className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onDeleteStudent(deleteCandidate.id);
                setDeleteCandidate(null);
              }}
              className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 cursor-pointer"
            >
              Confirm Removal
            </button>
          </div>
        </div>
      )}

      {/* Students Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="py-3 px-6 text-left">Student ID</th>
                <th className="py-3 px-4 text-left">Name</th>
                <th className="py-3 px-4 text-left">Section</th>
                <th className="py-3 px-4 text-left">Biometric Consent</th>
                <th className="py-3 px-4 text-right">Present</th>
                <th className="py-3 px-4 text-right">Absent</th>
                <th className="py-3 px-4 text-right">Attendance %</th>
                <th className="py-3 px-4 text-left">Registered</th>
                <th className="py-3 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-500">
                    {students.length === 0
                      ? 'No students registered yet. Click "Register Student" to add your first student.'
                      : 'No students match the current search or section filter.'}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((student) => {
                  const stats = computeStudentAttendanceStats(student.id, attendance);
                  const belowTarget = stats.total >= 3 && stats.rate < 80;
                  return (
                    <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6 font-mono text-xs font-medium text-[#0F1B33] whitespace-nowrap">
                        {student.id}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#0F1B33] whitespace-nowrap">
                        {student.name}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        {student.section}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onToggleConsent(student.id, !student.biometricConsent)}
                          className={`text-xs font-medium px-2.5 py-1 rounded-md border transition-colors cursor-pointer ${
                            student.biometricConsent
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                          title="Click to grant or revoke biometric attendance consent"
                        >
                          {student.biometricConsent ? 'Consented' : 'Manual Only'}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {stats.present}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-red-700">
                        {stats.absent}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            belowTarget ? 'text-red-700' : 'text-[#0F1B33]'
                          }`}
                        >
                          {stats.rate}%
                        </span>
                        {belowTarget && (
                          <span className="ml-2 text-xs text-red-700">Follow up</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {student.registeredAt}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(student)}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#0F1B33] cursor-pointer"
                            aria-label={`Edit ${student.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(student)}
                            disabled={role !== 'admin' && role !== 'teacher'}
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                            aria-label={`Remove ${student.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-6 py-3 bg-[#F8FAFC] border-t border-slate-100 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <span>
            Showing {filteredStudents.length} of {students.length} students ·{' '}
            <strong className="text-emerald-700 font-mono tabular-nums">{consentedCount}</strong> consented for scan ·{' '}
            <strong className="text-amber-700 font-mono tabular-nums">{students.length - consentedCount}</strong> manual-only
          </span>
          <span>Active role: {role === 'admin' ? 'Administrator' : 'Teacher'}</span>
        </div>
      </section>
    </div>
  );
}
