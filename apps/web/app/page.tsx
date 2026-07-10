"use client";

import {
  Archive,
  BarChart3,
  CalendarDays,
  Check,
  Clipboard,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Loader2,
  ListTodo,
  MessageSquarePlus,
  Pencil,
  Plus,
  RefreshCcw,
  Send,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  api,
  AiSettings,
  Candidate,
  GeneratedReport,
  Priority,
  Project,
  ProjectStatus,
  Report,
  ReportType,
  Task,
  TaskProgress,
  TaskStatus,
  TaskType,
  WorkLog,
} from "@/lib/api";

const statusLabels: Record<TaskStatus, string> = {
  todo: "计划中",
  doing: "进行中",
  done: "已完成",
  blocked: "阻塞",
  cancelled: "已取消",
};

const typeLabels: Record<TaskType, string> = {
  plan: "计划",
  progress: "进展",
  issue: "问题",
  meeting: "会议",
  temporary: "临时",
};

const statuses = Object.keys(statusLabels) as TaskStatus[];
const types = Object.keys(typeLabels) as TaskType[];
const priorities: Priority[] = ["low", "medium", "high"];
const projectStatuses: ProjectStatus[] = ["active", "paused", "done", "archived"];
const projectStatusLabels: Record<ProjectStatus, string> = {
  active: "活跃",
  paused: "暂停",
  done: "完成",
  archived: "归档",
};
const priorityLabels: Record<Priority, string> = {
  low: "低",
  medium: "中",
  high: "高",
};
const reportTypeLabels: Record<ReportType, string> = {
  daily: "日报",
  weekly: "周报",
};

type DraftCandidate = Candidate & {
  clientId: string;
};

type ProgressForm = {
  content: string;
  statusAfter: TaskStatus;
  nextActionDate: string;
};

function createClientId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function toDraftCandidate(candidate: Candidate): DraftCandidate {
  return { ...candidate, clientId: createClientId() };
}

function todayISO() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
}

function weekRangeISO(baseDate: string) {
  const date = new Date(`${baseDate}T00:00:00+08:00`);
  const day = date.getDay() || 7;
  const start = new Date(date);
  start.setDate(date.getDate() - day + 1);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return {
    start: start.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }),
    end: end.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }),
  };
}

function weekDaysISO(baseDate: string) {
  const range = weekRangeISO(baseDate);
  const start = new Date(`${range.start}T00:00:00+08:00`);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
  });
}

function plusDays(dateString: string, days: number) {
  const date = new Date(`${dateString}T00:00:00+08:00`);
  date.setDate(date.getDate() + days);
  return date.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
}

function deadlineText(task: Task, baseDate: string) {
  if (!task.due_date || ["done", "cancelled"].includes(task.status)) return null;
  if (task.due_date < baseDate) return "已逾期";
  if (task.due_date === baseDate) return "今日截止";
  if (task.due_date <= plusDays(baseDate, 3)) return `${task.due_date.slice(5)} 截止`;
  return `截止 ${task.due_date.slice(5)}`;
}

export default function Home() {
  const [view, setView] = useState<"today" | "tasks" | "projects" | "reports" | "settings">("today");
  const [workDate, setWorkDate] = useState(todayISO());
  const [rawInput, setRawInput] = useState("");
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allTasks, setAllTasks] = useState<Task[]>([]);
  const [projectTasks, setProjectTasks] = useState<Task[]>([]);
  const [taskProgresses, setTaskProgresses] = useState<TaskProgress[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [worklogs, setWorklogs] = useState<WorkLog[]>([]);
  const [candidates, setCandidates] = useState<DraftCandidate[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [report, setReport] = useState<GeneratedReport | null>(null);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [activeReportType, setActiveReportType] = useState<ReportType>("daily");
  const [draftReportRange, setDraftReportRange] = useState({ startDate: todayISO(), endDate: todayISO() });
  const [reportRange, setReportRange] = useState(() => {
    const week = weekRangeISO(todayISO());
    return { startDate: todayISO(), endDate: todayISO(), weekStartDate: week.start, weekEndDate: week.end };
  });
  const [reportFilters, setReportFilters] = useState<{ type: "" | ReportType; startDate: string; endDate: string }>({
    type: "",
    startDate: "",
    endDate: "",
  });
  const [reportContent, setReportContent] = useState("");
  const [aiSettings, setAiSettings] = useState<AiSettings | null>(null);
  const [aiForm, setAiForm] = useState({ apiKey: "", baseUrl: "", model: "gpt-4.1-mini" });
  const [loading, setLoading] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [taskFilters, setTaskFilters] = useState({ projectId: "", status: "", type: "", schedule: "" });
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [expandedProgressTaskId, setExpandedProgressTaskId] = useState<string | null>(null);
  const [progressForms, setProgressForms] = useState<Record<string, ProgressForm>>({});
  const [editingProgressId, setEditingProgressId] = useState<string | null>(null);
  const [progressEditForm, setProgressEditForm] = useState<ProgressForm>({ content: "", statusAfter: "doing", nextActionDate: todayISO() });
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [projectModalMode, setProjectModalMode] = useState<"create" | "edit" | null>(null);
  const [projectEditForm, setProjectEditForm] = useState({ name: "", description: "" });
  const [taskForm, setTaskForm] = useState({
    title: "",
    projectId: "",
    type: "plan" as TaskType,
    status: "todo" as TaskStatus,
    priority: "medium" as Priority,
    workDate: todayISO(),
    startDate: "",
    dueDate: "",
    nextActionDate: todayISO(),
    note: "",
  });
  const [projectForm, setProjectForm] = useState({ name: "", description: "" });

  async function loadTasks() {
    const data = await api.listTasks(workDate);
    setTasks(data);
  }

  async function loadAllTasks() {
    const data = await api.listTasks({
      projectId: taskFilters.projectId || undefined,
      status: taskFilters.status as TaskStatus | undefined,
      type: taskFilters.type as TaskType | undefined,
    });
    setAllTasks(data);
  }

  async function loadProjectTasks() {
    const data = await api.listTasks({});
    setProjectTasks(data);
  }

  async function loadTaskProgresses() {
    const data = await api.listTaskProgresses();
    setTaskProgresses(data);
  }

  async function loadProjects() {
    const data = await api.listProjects();
    setProjects(data);
  }

  async function loadReports() {
    const data = await api.listReports({
      type: reportFilters.type || undefined,
      startDate: reportFilters.startDate || undefined,
      endDate: reportFilters.endDate || undefined,
    });
    setReports(data);
  }

  async function loadWorklogs() {
    const data = await api.listWorklogs();
    setWorklogs(data);
  }

  async function loadAiSettings() {
    const data = await api.getAiSettings();
    setAiSettings(data);
    setAiForm((current) => ({
      ...current,
      baseUrl: data.baseUrl ?? "",
      model: data.model,
    }));
  }

  useEffect(() => {
    loadTasks().catch((error) => setMessage(error.message));
  }, [workDate]);

  useEffect(() => {
    loadReports().catch((error) => setMessage(error.message));
  }, [reportFilters]);

  useEffect(() => {
    loadProjects().catch((error) => setMessage(error.message));
    loadProjectTasks().catch((error) => setMessage(error.message));
    loadTaskProgresses().catch((error) => setMessage(error.message));
    loadAiSettings().catch((error) => setMessage(error.message));
    loadWorklogs().catch((error) => setMessage(error.message));
  }, []);

  useEffect(() => {
    loadAllTasks().catch((error) => setMessage(error.message));
  }, [taskFilters]);

  const groupedTasks = useMemo(() => {
    return statuses.map((status) => ({
      status,
      items: tasks.filter((task) => task.status === status),
    }));
  }, [tasks]);

  const todayTaskStats = useMemo(() => {
    const done = tasks.filter((task) => task.status === "done").length;
    const active = tasks.filter((task) => ["todo", "doing"].includes(task.status)).length;
    const overdue = tasks.filter((task) => task.due_date && task.due_date < workDate && !["done", "cancelled"].includes(task.status)).length;
    const upcoming = tasks.filter(
      (task) => task.due_date && task.due_date >= workDate && task.due_date <= plusDays(workDate, 3) && !["done", "cancelled"].includes(task.status),
    ).length;
    return { total: tasks.length, done, overdue, upcoming, active };
  }, [tasks, workDate]);

  async function parseInput() {
    if (rawInput.trim().length < 2) {
      setMessage("请至少输入 2 个字");
      return;
    }
    setLoading("parse");
    setMessage("");
    try {
      const data = await api.parseWorklog(rawInput, workDate);
      setCandidates(data.candidates.map(toDraftCandidate));
      if (!data.candidates.length) setMessage("没有识别出任务，可以直接补一条候选项。");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "解析失败");
    } finally {
      setLoading(null);
    }
  }

  async function saveCandidates() {
    const cleanedCandidates = candidates
      .map(({ clientId: _clientId, ...candidate }) => ({ ...candidate, title: candidate.title.trim() }))
      .filter((candidate) => candidate.title);
    if (!cleanedCandidates.length) {
      setMessage("请至少保留 1 条有标题的候选任务");
      return;
    }
    setLoading("save");
    setMessage("");
    try {
      const sourceInput =
        rawInput.trim() ||
        `手动保存：${cleanedCandidates
          .map((candidate) => candidate.title)
          .slice(0, 3)
          .join("；")}`;
      await api.saveWorklog(sourceInput, workDate, cleanedCandidates);
      setRawInput("");
      setCandidates([]);
      setQuickCaptureOpen(false);
      await loadTasks();
      await loadAllTasks();
      await loadProjectTasks();
      await loadWorklogs();
      setMessage("记录已保存");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存失败");
    } finally {
      setLoading(null);
    }
  }

  async function updateStatus(taskId: string, status: TaskStatus) {
    await api.updateTaskStatus(taskId, status);
    await loadTasks();
    await loadAllTasks();
    await loadProjectTasks();
  }

  function progressFormFor(task: Task): ProgressForm {
    return progressForms[task.id] ?? {
      content: "",
      statusAfter: task.status,
      nextActionDate: task.next_action_date,
    };
  }

  function updateProgressForm(task: Task, patch: Partial<ProgressForm>) {
    setProgressForms((forms) => ({
      ...forms,
      [task.id]: {
        ...(forms[task.id] ?? { content: "", statusAfter: task.status, nextActionDate: task.next_action_date }),
        ...patch,
      },
    }));
  }

  function toggleProgressComposer(task: Task) {
    setExpandedProgressTaskId((current) => (current === task.id ? null : task.id));
    setProgressForms((forms) => forms[task.id] ? forms : { ...forms, [task.id]: progressFormFor(task) });
  }

  async function saveTaskProgress(task: Task) {
    const form = progressFormFor(task);
    if (!form.content.trim()) {
      setMessage("请填写当天对此任务做了什么");
      return;
    }
    setLoading(`save-progress-${task.id}`);
    setMessage("");
    try {
      await api.createTaskProgress(task.id, {
        progressDate: workDate,
        content: form.content.trim(),
        statusAfter: form.statusAfter,
        nextActionDate: form.nextActionDate || null,
      });
      setProgressForms((forms) => ({
        ...forms,
        [task.id]: { content: "", statusAfter: form.statusAfter, nextActionDate: form.nextActionDate },
      }));
      await Promise.all([loadTasks(), loadAllTasks(), loadProjectTasks(), loadTaskProgresses()]);
      setMessage("任务进度已保存");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存任务进度失败");
    } finally {
      setLoading(null);
    }
  }

  function startEditProgress(progress: TaskProgress) {
    setEditingProgressId(progress.id);
    setProgressEditForm({
      content: progress.content,
      statusAfter: progress.status_after ?? "doing",
      nextActionDate: progress.next_action_date ?? "",
    });
  }

  async function saveProgressEdit(progress: TaskProgress) {
    if (!progressEditForm.content.trim()) {
      setMessage("进度说明不能为空");
      return;
    }
    setLoading(`edit-progress-${progress.id}`);
    try {
      await api.updateTaskProgress(progress.id, {
        content: progressEditForm.content.trim(),
        statusAfter: progressEditForm.statusAfter,
        nextActionDate: progressEditForm.nextActionDate || null,
      });
      setEditingProgressId(null);
      await Promise.all([loadTasks(), loadAllTasks(), loadProjectTasks(), loadTaskProgresses()]);
      setMessage("任务进度已更新");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新任务进度失败");
    } finally {
      setLoading(null);
    }
  }

  async function deleteTaskProgress(progressId: string) {
    setLoading(`delete-progress-${progressId}`);
    try {
      await api.deleteTaskProgress(progressId);
      if (editingProgressId === progressId) setEditingProgressId(null);
      await loadTaskProgresses();
      setMessage("任务进度已删除");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除任务进度失败");
    } finally {
      setLoading(null);
    }
  }

  async function createTask() {
    if (!taskForm.title.trim()) {
      setMessage("任务标题不能为空");
      return;
    }
    setLoading("create-task");
    setMessage("");
    try {
      await api.createTask({
        title: taskForm.title.trim(),
        projectId: taskForm.projectId || undefined,
        type: taskForm.type,
        status: taskForm.status,
        priority: taskForm.priority,
        workDate: taskForm.workDate,
        startDate: taskForm.startDate || null,
        dueDate: taskForm.dueDate || null,
        nextActionDate: taskForm.nextActionDate || taskForm.workDate,
        note: taskForm.note || null,
      });
      setTaskForm({ ...taskForm, title: "", note: "" });
      await loadTasks();
      await loadAllTasks();
      await loadProjectTasks();
      await loadTaskProgresses();
      setTaskModalOpen(false);
      setMessage("任务已创建");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "创建任务失败");
    } finally {
      setLoading(null);
    }
  }

  async function deleteTask(taskId: string) {
    setLoading(`delete-task-${taskId}`);
    try {
      await api.deleteTask(taskId);
      await loadTasks();
      await loadAllTasks();
      await loadProjectTasks();
      await loadTaskProgresses();
      setMessage("任务已删除");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除任务失败");
    } finally {
      setLoading(null);
    }
  }

  function startEditTask(task: Task) {
    setEditingTask(task);
    setTaskModalOpen(true);
    setTaskForm({
      title: task.title,
      projectId: task.project_id,
      type: task.type,
      status: task.status,
      priority: task.priority,
      workDate: task.work_date,
      startDate: task.start_date ?? "",
      dueDate: task.due_date ?? "",
      nextActionDate: task.next_action_date,
      note: task.note ?? "",
    });
    setMessage(`正在编辑：${task.title}`);
  }

  async function saveTaskEdit() {
    if (!editingTask) return;
    if (!taskForm.title.trim()) {
      setMessage("任务标题不能为空");
      return;
    }
    setLoading("edit-task");
    try {
      await api.updateTask(editingTask.id, {
        title: taskForm.title.trim(),
        projectId: taskForm.projectId,
        type: taskForm.type,
        status: taskForm.status,
        priority: taskForm.priority,
        workDate: taskForm.workDate,
        startDate: taskForm.startDate || null,
        dueDate: taskForm.dueDate || null,
        nextActionDate: taskForm.nextActionDate || taskForm.workDate,
        note: taskForm.note || null,
      });
      setEditingTask(null);
      setTaskModalOpen(false);
      setTaskForm({
        title: "",
        projectId: "",
        type: "plan",
        status: "todo",
        priority: "medium",
        workDate: todayISO(),
        startDate: "",
        dueDate: "",
        nextActionDate: todayISO(),
        note: "",
      });
      await loadTasks();
      await loadAllTasks();
      await loadProjectTasks();
      setMessage("任务已更新");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新任务失败");
    } finally {
      setLoading(null);
    }
  }

  function cancelTaskEdit() {
    setEditingTask(null);
    setTaskModalOpen(false);
    setTaskForm({
      title: "",
      projectId: "",
      type: "plan",
      status: "todo",
      priority: "medium",
      workDate: todayISO(),
      startDate: "",
      dueDate: "",
      nextActionDate: todayISO(),
      note: "",
    });
  }

  function openNewTask() {
    setEditingTask(null);
    setTaskForm({
      title: "",
      projectId: "",
      type: "plan",
      status: "todo",
      priority: "medium",
      workDate,
      startDate: "",
      dueDate: "",
      nextActionDate: workDate,
      note: "",
    });
    setTaskModalOpen(true);
  }

  async function createProject() {
    if (!projectForm.name.trim()) {
      setMessage("项目名称不能为空");
      return;
    }
    setLoading("create-project");
    setMessage("");
    try {
      await api.createProject({ name: projectForm.name.trim(), description: projectForm.description || null });
      setProjectForm({ name: "", description: "" });
      setProjectModalMode(null);
      await loadProjects();
      setSelectedProjectId((current) => current || "");
      setMessage("项目已创建");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "创建项目失败");
    } finally {
      setLoading(null);
    }
  }

  async function updateProjectStatus(projectId: string, status: ProjectStatus) {
    await api.updateProject(projectId, { status });
    await loadProjects();
    setMessage(status === "archived" ? "项目已归档" : "项目状态已更新");
  }

  async function saveProjectEdit() {
    if (!selectedProject) return;
    if (!projectEditForm.name.trim()) {
      setMessage("项目名称不能为空");
      return;
    }
    setLoading("edit-project");
    try {
      const saved = await api.updateProject(selectedProject.id, {
        name: projectEditForm.name.trim(),
        description: projectEditForm.description || null,
      });
      await loadProjects();
      setSelectedProjectId(saved.id);
      setProjectModalMode(null);
      setMessage("项目信息已更新");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "更新项目失败");
    } finally {
      setLoading(null);
    }
  }

  async function deleteProject(projectId: string) {
    setLoading(`delete-project-${projectId}`);
    try {
      await api.deleteProject(projectId);
      await loadProjects();
      await loadProjectTasks();
      if (selectedProjectId === projectId) setSelectedProjectId("");
      setMessage("项目已删除");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除项目失败");
    } finally {
      setLoading(null);
    }
  }

  async function generateDailyReport() {
    if (!taskProgresses.some((progress) => progress.progress_date === workDate)) {
      setMessage("请先为至少一项任务补充当天进度，再生成日报");
      return;
    }
    setLoading("report");
    setMessage("");
    try {
      const data = await api.generateReport("daily", workDate, workDate);
      setReport(data);
      setSelectedReportId(null);
      setActiveReportType("daily");
      setDraftReportRange({ startDate: workDate, endDate: workDate });
      setReportContent(data.content);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "生成失败");
    } finally {
      setLoading(null);
    }
  }

  async function saveReport() {
    if (!report) return;
    setLoading("save-report");
    try {
      const saved = selectedReportId
        ? await api.updateReport(selectedReportId, { title: report.title, content: reportContent })
        : await api.saveReport(activeReportType, draftReportRange.startDate, draftReportRange.endDate, {
            ...report,
            content: reportContent,
          });
      setSelectedReportId(saved.id);
      setActiveReportType(saved.type);
      setReport({ title: saved.title, content: saved.content });
      setReportContent(saved.content);
      await loadReports();
      setMessage(selectedReportId ? "报告已更新" : "报告已保存");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存报告失败");
    } finally {
      setLoading(null);
    }
  }

  async function generateManagedReport(type: ReportType) {
    const startDate = type === "daily" ? reportRange.startDate : reportRange.weekStartDate;
    const endDate = type === "daily" ? reportRange.startDate : reportRange.weekEndDate;
    if (!taskProgresses.some((progress) => progress.progress_date >= startDate && progress.progress_date <= endDate)) {
      setMessage(`所选范围内还没有任务进度，无法生成${reportTypeLabels[type]}`);
      return;
    }
    setLoading(`generate-${type}`);
    setMessage("");
    try {
      const data = await api.generateReport(type, startDate, endDate);
      setReport(data);
      setSelectedReportId(null);
      setActiveReportType(type);
      setDraftReportRange({ startDate, endDate });
      setReportContent(data.content);
      setView("reports");
      setMessage(`${reportTypeLabels[type]}已生成，可编辑后保存`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `生成${reportTypeLabels[type]}失败`);
    } finally {
      setLoading(null);
    }
  }

  async function deleteReport(reportId: string) {
    setLoading(`delete-report-${reportId}`);
    try {
      await api.deleteReport(reportId);
      if (selectedReportId === reportId) {
        setSelectedReportId(null);
        setReport(null);
        setReportContent("");
      }
      await loadReports();
      setMessage("报告已删除");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "删除报告失败");
    } finally {
      setLoading(null);
    }
  }

  async function saveAiSettings() {
    setLoading("save-ai-settings");
    setMessage("");
    try {
      const payload: { apiKey?: string; baseUrl?: string; model?: string } = {
        baseUrl: aiForm.baseUrl,
        model: aiForm.model,
      };
      if (aiForm.apiKey.trim()) payload.apiKey = aiForm.apiKey.trim();
      const saved = await api.updateAiSettings(payload);
      setAiSettings(saved);
      setAiForm({ apiKey: "", baseUrl: saved.baseUrl ?? "", model: saved.model });
      setMessage("AI 配置已保存");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "保存 AI 配置失败");
    } finally {
      setLoading(null);
    }
  }

  async function clearAiKey() {
    setLoading("clear-ai-key");
    setMessage("");
    try {
      const saved = await api.updateAiSettings({ apiKey: "", baseUrl: aiForm.baseUrl, model: aiForm.model });
      setAiSettings(saved);
      setAiForm({ apiKey: "", baseUrl: saved.baseUrl ?? "", model: saved.model });
      setMessage("AI Key 已清空，已切回本地兜底模式");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "清空 AI Key 失败");
    } finally {
      setLoading(null);
    }
  }

  function updateCandidate(index: number, patch: Partial<Candidate>) {
    setCandidates((items) => items.map((item, current) => (current === index ? { ...item, ...patch } : item)));
  }

  function addCandidate() {
    setCandidates((items) => [
      ...items,
      {
        title: "",
        projectName: "未归类",
        type: "plan",
        status: "todo",
        priority: "medium",
        workDate,
        startDate: "",
        dueDate: "",
        nextActionDate: workDate,
        note: "",
        clientId: createClientId(),
      },
    ]);
  }

  function openReport(item: Report) {
    setSelectedReportId(item.id);
    setActiveReportType(item.type);
    setDraftReportRange({ startDate: item.start_date, endDate: item.end_date });
    setReport({ title: item.title, content: item.content });
    setReportContent(item.content);
    setView("reports");
    setMessage(`已打开：${item.title}`);
  }

  const projectTaskCounts = useMemo(() => {
    const counts = new Map<string, { total: number; blocked: number; unfinished: number; overdue: number; dueSoon: number }>();
    projectTasks.forEach((task) => {
      const current = counts.get(task.project_id) ?? { total: 0, blocked: 0, unfinished: 0, overdue: 0, dueSoon: 0 };
      current.total += 1;
      if (task.status === "blocked") current.blocked += 1;
      if (!["done", "cancelled"].includes(task.status)) {
        current.unfinished += 1;
        if (task.due_date && task.due_date < workDate) current.overdue += 1;
        if (task.due_date && task.due_date >= workDate && task.due_date <= plusDays(workDate, 3)) current.dueSoon += 1;
      }
      counts.set(task.project_id, current);
    });
    return counts;
  }, [projectTasks, workDate]);

  const visibleTasks = useMemo(() => {
    if (!taskFilters.schedule) return allTasks;
    return allTasks.filter((task) => {
      const active = !["done", "cancelled"].includes(task.status);
      if (taskFilters.schedule === "today") return active && task.next_action_date <= workDate;
      if (taskFilters.schedule === "overdue") return active && Boolean(task.due_date && task.due_date < workDate);
      if (taskFilters.schedule === "upcoming") {
        return active && Boolean(task.due_date && task.due_date >= workDate && task.due_date <= plusDays(workDate, 7));
      }
      if (taskFilters.schedule === "no-deadline") return active && !task.due_date;
      return true;
    });
  }, [allTasks, taskFilters.schedule, workDate]);

  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedProjectId) ?? projects[0] ?? null,
    [projects, selectedProjectId],
  );

  useEffect(() => {
    if (!selectedProject) {
      setProjectEditForm({ name: "", description: "" });
      return;
    }
    setProjectEditForm({ name: selectedProject.name, description: selectedProject.description ?? "" });
  }, [selectedProject]);

  const selectedProjectTasks = useMemo(() => {
    if (!selectedProject) return [];
    return projectTasks.filter((task) => task.project_id === selectedProject.id);
  }, [projectTasks, selectedProject]);

  const weekDays = useMemo(() => weekDaysISO(workDate), [workDate]);
  const weekdayLabels = ["一", "二", "三", "四", "五", "六", "日"];

  return (
    <main className="shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brandMark">工</span>
          <div>
            <strong>个人工作助手</strong>
            <small>Local Workbench</small>
          </div>
        </div>
        <nav>
          <button className={view === "today" ? "active" : ""} type="button" onClick={() => setView("today")}>
            <LayoutDashboard size={18} />
            <span>今日工作台</span>
          </button>
          <button className={view === "tasks" ? "active" : ""} type="button" onClick={() => setView("tasks")}>
            <ListTodo size={18} />
            <span>任务</span>
          </button>
          <button className={view === "projects" ? "active" : ""} type="button" onClick={() => setView("projects")}>
            <FolderKanban size={18} />
            <span>项目</span>
          </button>
          <button className={view === "reports" ? "active" : ""} type="button" onClick={() => setView("reports")}>
            <BarChart3 size={18} />
            <span>报告</span>
          </button>
          <button className={view === "settings" ? "active" : ""} type="button" onClick={() => setView("settings")}>
            <Settings size={18} />
            <span>设置</span>
          </button>
        </nav>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Asia/Shanghai</p>
            <h1>
              {view === "today"
                ? "今日工作台"
                : view === "tasks"
                  ? "任务"
                  : view === "projects"
                    ? "项目"
                    : view === "reports"
                      ? "报告"
                      : "设置"}
            </h1>
          </div>
          <div className="topbarActions">
            {view === "today" ? (
              <button className="primary compact" type="button" onClick={() => setQuickCaptureOpen(true)}>
                <Plus size={16} />
                快速记录
                {candidates.length ? <span className="buttonCount">{candidates.length}</span> : null}
              </button>
            ) : null}
            <div className="dateBox">
              <label>工作日期</label>
              <div className="dateField">
                <CalendarDays size={16} />
                <input type="date" value={workDate} onChange={(event) => setWorkDate(event.target.value)} />
              </div>
            </div>
          </div>
        </header>

        <section className="weekStrip" aria-label="本周日期">
          {weekDays.map((day, index) => {
            const dayTasks = projectTasks.filter(
              (task) => task.next_action_date === day && !["done", "cancelled"].includes(task.status),
            );
            const isSelected = day === workDate;
            const isToday = day === todayISO();
            return (
              <button className={isSelected ? "weekDay selected" : "weekDay"} type="button" key={day} onClick={() => setWorkDate(day)}>
                <span>周{weekdayLabels[index]}</span>
                <strong>{day.slice(5)}</strong>
                <small>{isToday ? `今天 / ${dayTasks.length} 待推进` : `${dayTasks.length} 待推进`}</small>
              </button>
            );
          })}
        </section>

        <div className={message ? "toast" : "toastSlot"} aria-live="polite">
          {message}
        </div>

        <div className="viewFrame">
        {view === "today" ? (
          <section className="todayCockpit">
          {quickCaptureOpen ? (
            <div className="modalBackdrop" role="presentation" onMouseDown={() => setQuickCaptureOpen(false)}>
              <section
                className="modalShell captureModal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="capture-modal-title"
                onMouseDown={(event) => event.stopPropagation()}
              >
                <div className="modalHead">
                  <div>
                    <p className="eyebrow">AI Capture</p>
                    <h2 id="capture-modal-title">快速记录工作</h2>
                  </div>
                  <button className="iconButton" type="button" onClick={() => setQuickCaptureOpen(false)} title="关闭" aria-label="关闭快速记录">
                    <X size={18} />
                  </button>
                </div>
                <div className={candidates.length ? "captureModalGrid hasCandidates" : "captureModalGrid"}>
          <div className="panel inputPanel">
            <div className="panelHead">
              <div>
                <h2>快速记录</h2>
                <p>计划、进展、阻塞、会议结论都可以放在这里。</p>
              </div>
              <button className="iconButton" type="button" onClick={() => setRawInput("")} title="清空输入" aria-label="清空输入">
                <RefreshCcw size={18} />
              </button>
            </div>
            <textarea
              value={rawInput}
              onChange={(event) => setRawInput(event.target.value)}
              placeholder="例如：今天完成 PRD 初稿，工作助手页面流程还需要补异常状态。"
            />
            <div className="actions">
              <button className="primary" type="button" onClick={parseInput} disabled={loading === "parse"}>
                {loading === "parse" ? <Loader2 className="spin" size={18} /> : <Send size={18} />}
                解析记录
              </button>
              <button className="secondary" type="button" onClick={addCandidate}>
                <Plus size={18} />
                手动补充
              </button>
            </div>
          </div>

          <div className="panel">
            <div className="panelHead">
              <div>
                <h2>候选确认</h2>
                <p>{candidates.length ? `${candidates.length} 条待保存` : "解析后在这里修正字段。"}</p>
              </div>
              <button
                className="primary compact"
                type="button"
                onClick={saveCandidates}
                disabled={!candidates.length || loading === "save"}
              >
                {loading === "save" ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
                保存
              </button>
            </div>
            <div className="candidateList">
              {candidates.map((candidate, index) => (
                <article className="candidate" key={candidate.clientId}>
                  <input
                    className="titleInput"
                    value={candidate.title}
                    onChange={(event) => updateCandidate(index, { title: event.target.value })}
                    placeholder="任务标题"
                  />
                  <div className="candidateGrid">
                    <select
                      value={candidate.projectName || "未归类"}
                      onChange={(event) => updateCandidate(index, { projectName: event.target.value })}
                      aria-label="选择项目"
                    >
                      <option value="未归类">未归类</option>
                      {candidate.projectName &&
                      candidate.projectName !== "未归类" &&
                      !projects.some((project) => project.name === candidate.projectName) ? (
                        <option value={candidate.projectName}>{candidate.projectName}</option>
                      ) : null}
                      {projects
                        .filter((project) => project.name !== "未归类")
                        .map((project) => (
                          <option key={project.id} value={project.name}>
                            {project.name}
                          </option>
                        ))}
                    </select>
                    <select
                      value={candidate.status}
                      onChange={(event) => updateCandidate(index, { status: event.target.value as TaskStatus })}
                      aria-label="任务状态"
                    >
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {statusLabels[status]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={candidate.type}
                      onChange={(event) => updateCandidate(index, { type: event.target.value as TaskType })}
                      aria-label="任务类型"
                    >
                      {types.map((type) => (
                        <option key={type} value={type}>
                          {typeLabels[type]}
                        </option>
                      ))}
                    </select>
                    <select
                      value={candidate.priority}
                      onChange={(event) => updateCandidate(index, { priority: event.target.value as Priority })}
                      aria-label="任务优先级"
                    >
                      {priorities.map((priority) => (
                        <option key={priority} value={priority}>
                          {priorityLabels[priority]}
                        </option>
                      ))}
                    </select>
                    <button
                      className="iconButton danger"
                      type="button"
                      onClick={() => setCandidates((items) => items.filter((_, current) => current !== index))}
                      title="删除候选项"
                      aria-label="删除候选项"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <div className="candidateSchedule" aria-label="任务时间安排">
                    <label className="fieldLabel">
                      开始日期
                      <input
                        type="date"
                        value={candidate.startDate ?? ""}
                        onChange={(event) => updateCandidate(index, { startDate: event.target.value || null })}
                      />
                    </label>
                    <label className="fieldLabel">
                      截止日期
                      <input
                        type="date"
                        value={candidate.dueDate ?? ""}
                        onChange={(event) => updateCandidate(index, { dueDate: event.target.value || null })}
                      />
                    </label>
                    <label className="fieldLabel">
                      下次推进
                      <input
                        type="date"
                        value={candidate.nextActionDate ?? candidate.workDate}
                        onChange={(event) => updateCandidate(index, { nextActionDate: event.target.value || candidate.workDate })}
                      />
                    </label>
                  </div>
                  <textarea
                    className="candidateNote"
                    value={candidate.note ?? ""}
                    onChange={(event) => updateCandidate(index, { note: event.target.value })}
                    placeholder="补充说明、会议上下文或邮件原句"
                  />
                </article>
              ))}
              {!candidates.length ? <p className="empty">还没有候选任务。</p> : null}
            </div>
          </div>
                </div>
              </section>
            </div>
          ) : null}
          <div className="panel taskPanel">
            <div className="panelHead">
              <div>
                <h2>当日推进</h2>
                <p>{tasks.length ? `${tasks.length} 条需处理或当日完成任务` : "当天没有待推进或刚完成的任务。"}</p>
              </div>
              <button className="secondary compact" type="button" onClick={generateDailyReport}>
                {loading === "report" ? <Loader2 className="spin" size={16} /> : <FileText size={16} />}
                生成日报
              </button>
            </div>
            <div className="taskRadar" aria-label="今日任务概览">
              <span>
                <strong>{todayTaskStats.active}</strong>
                待推进
              </span>
              <span>
                <strong>{todayTaskStats.done}</strong>
                当日完成
              </span>
              <span className={todayTaskStats.upcoming ? "warning" : ""}>
                <strong>{todayTaskStats.upcoming}</strong>
                3 日内截止
              </span>
              <span className={todayTaskStats.overdue ? "warning dangerMetric" : "dangerMetric"}>
                <strong>{todayTaskStats.overdue}</strong>
                已逾期
              </span>
            </div>
            <div className="taskGroups">
              {groupedTasks.filter(({ items }) => items.length).map(({ status, items }) => (
                <div className="taskGroup" key={status}>
                  <h3>
                    {statusLabels[status]} <span>{items.length}</span>
                  </h3>
                  {items.map((task) => {
                    const isProgressOpen = expandedProgressTaskId === task.id;
                    const form = progressFormFor(task);
                    const dayProgresses = taskProgresses.filter((progress) => progress.task_id === task.id && progress.progress_date === workDate);
                    return (
                      <article className={isProgressOpen ? "task progressOpen" : "task"} key={task.id}>
                        <div>
                          <strong>{task.title}</strong>
                          <p>
                            {task.project_name} / {typeLabels[task.type]}
                          </p>
                          <div className="taskTiming">
                            <span>下次 {task.next_action_date}</span>
                            {deadlineText(task, workDate) ? <span className={task.due_date && task.due_date < workDate ? "overdue" : ""}>{deadlineText(task, workDate)}</span> : null}
                          </div>
                        </div>
                        <select value={task.status} onChange={(event) => updateStatus(task.id, event.target.value as TaskStatus)}>
                          {statuses.map((item) => (
                            <option key={item} value={item}>
                              {statusLabels[item]}
                            </option>
                          ))}
                        </select>
                        <button
                          className="iconButton"
                          type="button"
                          onClick={() => startEditTask(task)}
                          title="调整任务时间"
                          aria-label="调整任务时间"
                        >
                          <CalendarDays size={16} />
                        </button>
                        <button
                          className={isProgressOpen ? "iconButton activeIcon" : "iconButton"}
                          type="button"
                          onClick={() => toggleProgressComposer(task)}
                          title="补充当天进度"
                          aria-label="补充当天进度"
                        >
                          <MessageSquarePlus size={16} />
                        </button>
                        {isProgressOpen ? (
                          <div className="progressComposer">
                            <textarea
                              value={form.content}
                              onChange={(event) => updateProgressForm(task, { content: event.target.value })}
                              placeholder="今天针对这项任务做了什么？"
                            />
                            <div className="progressComposerActions">
                              <select value={form.statusAfter} onChange={(event) => updateProgressForm(task, { statusAfter: event.target.value as TaskStatus })}>
                                {statuses.map((status) => (
                                  <option key={status} value={status}>
                                    {statusLabels[status]}
                                  </option>
                                ))}
                              </select>
                              <input type="date" value={form.nextActionDate} onChange={(event) => updateProgressForm(task, { nextActionDate: event.target.value })} />
                              <button className="primary compact" type="button" onClick={() => saveTaskProgress(task)} disabled={loading === `save-progress-${task.id}`}>
                                {loading === `save-progress-${task.id}` ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
                                保存进度
                              </button>
                            </div>
                            <div className="progressList">
                              {dayProgresses.map((progress) =>
                                editingProgressId === progress.id ? (
                                  <div className="progressEdit" key={progress.id}>
                                    <textarea value={progressEditForm.content} onChange={(event) => setProgressEditForm({ ...progressEditForm, content: event.target.value })} />
                                    <div className="progressComposerActions">
                                      <select value={progressEditForm.statusAfter} onChange={(event) => setProgressEditForm({ ...progressEditForm, statusAfter: event.target.value as TaskStatus })}>
                                        {statuses.map((status) => (
                                          <option key={status} value={status}>
                                            {statusLabels[status]}
                                          </option>
                                        ))}
                                      </select>
                                      <input type="date" value={progressEditForm.nextActionDate} onChange={(event) => setProgressEditForm({ ...progressEditForm, nextActionDate: event.target.value })} />
                                      <button className="secondary compact" type="button" onClick={() => saveProgressEdit(progress)} disabled={loading === `edit-progress-${progress.id}`}>
                                        保存修改
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <article className="progressEntry" key={progress.id}>
                                    <div>
                                      <p>{progress.content}</p>
                                      <small>
                                        {statusLabels[progress.status_after ?? task.status]}
                                        {progress.next_action_date ? ` / 下次推进 ${progress.next_action_date}` : ""}
                                      </small>
                                    </div>
                                    <div className="progressEntryActions">
                                      <button className="iconButton" type="button" onClick={() => startEditProgress(progress)} title="编辑进度" aria-label="编辑进度">
                                        <Pencil size={14} />
                                      </button>
                                      <button className="iconButton danger" type="button" onClick={() => deleteTaskProgress(progress.id)} title="删除进度" aria-label="删除进度">
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </article>
                                ),
                              )}
                              {!dayProgresses.length ? <p className="progressEmpty">这项任务今天还没有进度说明。</p> : null}
                            </div>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          <div className="panel reportPanel">
            <div className="panelHead">
              <div>
                <h2>日报预览</h2>
                <p>{report?.title ?? "生成后可以编辑、复制、保存。"}</p>
              </div>
              <div className="reportActions">
                <button
                  className="iconButton"
                  type="button"
                  onClick={() => navigator.clipboard.writeText(reportContent)}
                  disabled={!reportContent}
                  title="复制日报"
                  aria-label="复制日报"
                >
                  <Clipboard size={17} />
                </button>
                <button className="primary compact" type="button" onClick={saveReport} disabled={!report || loading === "save-report"}>
                  <Check size={16} />
                  保存
                </button>
              </div>
            </div>
            <textarea
              className="reportEditor"
              value={reportContent}
              onChange={(event) => setReportContent(event.target.value)}
              placeholder="日报内容会显示在这里。"
            />
            <div className="historyBlock">
              <div className="historyHead">
                <h3>历史报告</h3>
                <span>{reports.length}</span>
              </div>
              <div className="historyList">
                {reports.map((item) => (
                  <button className="historyItem" type="button" key={item.id} onClick={() => openReport(item)}>
                    <span>{item.title}</span>
                    <small>
                      {reportTypeLabels[item.type]} / {new Date(item.created_at).toLocaleString("zh-CN", { hour12: false })}
                    </small>
                  </button>
                ))}
                {!reports.length ? <p className="empty">还没有保存过的报告。</p> : null}
              </div>
            </div>
          </div>
        <div className="panel worklogPanel">
          <div className="panelHead">
            <div>
              <h2>工作日志历史</h2>
              <p>{worklogs.length ? `${worklogs.length} 条原始记录` : "还没有保存过的自然语言记录。"}</p>
            </div>
          </div>
          <div className="worklogList">
            {worklogs.slice(0, 8).map((log) => (
              <article className="worklogItem" key={log.id}>
                <div>
                  <strong>{log.work_date}</strong>
                  <p>{log.raw_input}</p>
                </div>
                <span>{log.parsed_task_ids?.length ?? 0} 个任务</span>
              </article>
            ))}
            {!worklogs.length ? <p className="empty">通过快速记录保存后，原始输入会出现在这里。</p> : null}
          </div>
        </div>
          </section>
        ) : null}

        {view === "tasks" ? (
          <section className="managementGrid taskManagement">
            {taskModalOpen ? (
              <div className="modalBackdrop" role="presentation" onMouseDown={cancelTaskEdit}>
                <div
                  className="panel createProjectPanel modalShell taskFormModal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="task-form-title"
                  onMouseDown={(event) => event.stopPropagation()}
                >
              <div className="panelHead">
                <div>
                  <h2 id="task-form-title">{editingTask ? "编辑任务" : "新增任务"}</h2>
                  <p>{editingTask ? "维护任务信息与时间安排；完成日期会随状态自动记录。" : "新增任务时安排下一次推进时间，任务可跨多天持续推进。"}</p>
                </div>
                <div className="inlineActions">
                  <button className="secondary compact" type="button" onClick={cancelTaskEdit}>
                    取消
                  </button>
                  <button
                    className="primary compact"
                    type="button"
                    onClick={editingTask ? saveTaskEdit : createTask}
                    disabled={loading === "create-task" || loading === "edit-task"}
                  >
                    {loading === "create-task" || loading === "edit-task" ? <Loader2 className="spin" size={16} /> : <Plus size={16} />}
                    {editingTask ? "更新" : "新增"}
                  </button>
                </div>
              </div>
              <div className="formStack">
                <input value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} placeholder="任务标题" />
                <div className="formGrid taskFormGrid">
                  <select value={taskForm.projectId} onChange={(event) => setTaskForm({ ...taskForm, projectId: event.target.value })}>
                    <option value="">未归类</option>
                    {projects.map((project) => (
                      <option value={project.id} key={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  <select value={taskForm.status} onChange={(event) => setTaskForm({ ...taskForm, status: event.target.value as TaskStatus })}>
                    {statuses.map((status) => (
                      <option value={status} key={status}>
                        {statusLabels[status]}
                      </option>
                    ))}
                  </select>
                  <select value={taskForm.type} onChange={(event) => setTaskForm({ ...taskForm, type: event.target.value as TaskType })}>
                    {types.map((type) => (
                      <option value={type} key={type}>
                        {typeLabels[type]}
                      </option>
                    ))}
                  </select>
                  <select value={taskForm.priority} onChange={(event) => setTaskForm({ ...taskForm, priority: event.target.value as Priority })}>
                    {priorities.map((priority) => (
                      <option value={priority} key={priority}>
                        {priorityLabels[priority]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="scheduleGrid" aria-label="任务时间安排">
                  <label className="fieldLabel">
                    开始日期
                    <input type="date" value={taskForm.startDate} onChange={(event) => setTaskForm({ ...taskForm, startDate: event.target.value })} />
                  </label>
                  <label className="fieldLabel">
                    截止日期
                    <input type="date" value={taskForm.dueDate} onChange={(event) => setTaskForm({ ...taskForm, dueDate: event.target.value })} />
                  </label>
                  <label className="fieldLabel">
                    下次推进
                    <input
                      type="date"
                      value={taskForm.nextActionDate}
                      onChange={(event) => setTaskForm({ ...taskForm, nextActionDate: event.target.value })}
                    />
                  </label>
                </div>
                {editingTask ? <p className="formHint">首次记录：{taskForm.workDate}</p> : null}
                <textarea className="smallTextarea" value={taskForm.note} onChange={(event) => setTaskForm({ ...taskForm, note: event.target.value })} placeholder="补充说明" />
                {editingTask ? (
                  <div className="progressTimeline">
                    <div className="timelineHead">
                      <h3>任务进度时间线</h3>
                      <span>{taskProgresses.filter((progress) => progress.task_id === editingTask.id).length}</span>
                    </div>
                    <div className="timelineList">
                      {taskProgresses
                        .filter((progress) => progress.task_id === editingTask.id)
                        .map((progress) => (
                          <article className="timelineEntry" key={progress.id}>
                            <strong>{progress.progress_date}</strong>
                            <p>{progress.content}</p>
                            <small>
                              {progress.status_after ? statusLabels[progress.status_after] : "未更新状态"}
                              {progress.next_action_date ? ` / 下次推进 ${progress.next_action_date}` : ""}
                            </small>
                          </article>
                        ))}
                      {!taskProgresses.some((progress) => progress.task_id === editingTask.id) ? <p className="empty">这项任务还没有进度记录。</p> : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
              </div>
            ) : null}

            <div className="panel listPanel taskListPanel">
              <div className="panelHead">
                <div>
                  <h2>任务筛选</h2>
                  <p>{visibleTasks.length ? `${visibleTasks.length} 条结果` : "暂无匹配任务。"}</p>
                </div>
                <div className="inlineActions">
                  <button className="secondary compact" type="button" onClick={() => setTaskFilters({ projectId: "", status: "", type: "", schedule: "" })}>
                    <RefreshCcw size={16} />
                    重置
                  </button>
                  <button className="primary compact" type="button" onClick={openNewTask}>
                    <Plus size={16} />
                    新增任务
                  </button>
                </div>
              </div>
              <div className="filters">
                <select value={taskFilters.projectId} onChange={(event) => setTaskFilters({ ...taskFilters, projectId: event.target.value })}>
                  <option value="">全部项目</option>
                  {projects.map((project) => (
                    <option value={project.id} key={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
                <select value={taskFilters.status} onChange={(event) => setTaskFilters({ ...taskFilters, status: event.target.value })}>
                  <option value="">全部状态</option>
                  {statuses.map((status) => (
                    <option value={status} key={status}>
                      {statusLabels[status]}
                    </option>
                  ))}
                </select>
                <select value={taskFilters.type} onChange={(event) => setTaskFilters({ ...taskFilters, type: event.target.value })}>
                  <option value="">全部类型</option>
                  {types.map((type) => (
                    <option value={type} key={type}>
                      {typeLabels[type]}
                    </option>
                  ))}
                </select>
                <select value={taskFilters.schedule} onChange={(event) => setTaskFilters({ ...taskFilters, schedule: event.target.value })}>
                  <option value="">全部时间</option>
                  <option value="today">今天需推进</option>
                  <option value="upcoming">7 天内截止</option>
                  <option value="overdue">已逾期</option>
                  <option value="no-deadline">未设置截止</option>
                </select>
              </div>
              <div className="tableList">
                {visibleTasks.map((task) => (
                  <article className="listRow taskManageRow" key={task.id}>
                    <div>
                      <strong>{task.title}</strong>
                      <p>
                        {task.project_name} / {typeLabels[task.type]} / {priorityLabels[task.priority]}
                      </p>
                      <div className="taskTiming">
                        <span>下次推进 {task.next_action_date}</span>
                        {task.start_date ? <span>开始 {task.start_date}</span> : null}
                        {deadlineText(task, workDate) ? <span className={task.due_date && task.due_date < workDate ? "overdue" : ""}>{deadlineText(task, workDate)}</span> : null}
                      </div>
                    </div>
                    <select value={task.status} onChange={(event) => updateStatus(task.id, event.target.value as TaskStatus)}>
                      {statuses.map((status) => (
                        <option value={status} key={status}>
                          {statusLabels[status]}
                        </option>
                      ))}
                    </select>
                    <button className="secondary compact" type="button" onClick={() => startEditTask(task)}>
                      编辑
                    </button>
                    <button className="iconButton danger" type="button" onClick={() => deleteTask(task.id)} title="删除任务" aria-label="删除任务">
                      <Trash2 size={16} />
                    </button>
                  </article>
                ))}
                {!visibleTasks.length ? <p className="empty">没有找到任务。</p> : null}
              </div>
            </div>
          </section>
        ) : null}

        {view === "projects" ? (
          <section className="managementGrid projectManagement">
            {projectModalMode === "create" ? (
              <div className="modalBackdrop" role="presentation" onMouseDown={() => setProjectModalMode(null)}>
                <div
                  className="panel reportGeneratePanel modalShell projectFormModal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="project-create-title"
                  onMouseDown={(event) => event.stopPropagation()}
                >
              <div className="panelHead">
                <div>
                  <h2 id="project-create-title">新增项目</h2>
                  <p>轻量维护项目归属，任务和报告会按项目归类。</p>
                </div>
                <div className="inlineActions">
                  <button className="secondary compact" type="button" onClick={() => setProjectModalMode(null)}>取消</button>
                  <button className="primary compact" type="button" onClick={createProject} disabled={loading === "create-project"}>
                    {loading === "create-project" ? <Loader2 className="spin" size={16} /> : <FolderKanban size={16} />}
                    创建
                  </button>
                </div>
              </div>
              <div className="formStack">
                <input value={projectForm.name} onChange={(event) => setProjectForm({ ...projectForm, name: event.target.value })} placeholder="项目名称" />
                <textarea className="smallTextarea" value={projectForm.description} onChange={(event) => setProjectForm({ ...projectForm, description: event.target.value })} placeholder="项目描述" />
              </div>
            </div>
              </div>
            ) : null}

            <div className="panel listPanel projectListPanel">
              <div className="panelHead">
                <div>
                  <h2>项目列表</h2>
                  <p>{projects.length ? `${projects.length} 个项目` : "还没有项目。"}</p>
                </div>
                <button
                  className="primary compact"
                  type="button"
                  onClick={() => {
                    setProjectForm({ name: "", description: "" });
                    setProjectModalMode("create");
                  }}
                >
                  <Plus size={16} />
                  新增项目
                </button>
              </div>
              <div className="projectGrid">
                {projects.map((project) => {
                  const count = projectTaskCounts.get(project.id) ?? { total: 0, blocked: 0, unfinished: 0, overdue: 0, dueSoon: 0 };
                  return (
                    <article className={selectedProject?.id === project.id ? "projectItem selected" : "projectItem"} key={project.id}>
                      <button className="projectSummary" type="button" onClick={() => setSelectedProjectId(project.id)}>
                        <div className="projectTitle">
                          <strong>{project.name}</strong>
                          <span>{projectStatusLabels[project.status]}</span>
                        </div>
                        <p>{project.description || "暂无描述"}</p>
                      </button>
                      <div className="metrics compactMetrics">
                        <span>任务 {count.total}</span>
                        <span>未完成 {count.unfinished}</span>
                        <span>阻塞 {count.blocked}</span>
                        {count.dueSoon ? <span className="metricWarning">临期 {count.dueSoon}</span> : null}
                        {count.overdue ? <span className="metricDanger">逾期 {count.overdue}</span> : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
            <div className="panel detailPanel projectInspector">
              <div className="panelHead">
                <div>
                  <h2>项目详情</h2>
                  <p>{selectedProject ? `${selectedProject.name} / ${projectStatusLabels[selectedProject.status]}` : "选择一个项目查看详情。"}</p>
                </div>
                {selectedProject ? (
                  <div className="projectDetailActions">
                    <select value={selectedProject.status} onChange={(event) => updateProjectStatus(selectedProject.id, event.target.value as ProjectStatus)}>
                      {projectStatuses.map((status) => (
                        <option value={status} key={status}>
                          {projectStatusLabels[status]}
                        </option>
                      ))}
                    </select>
                    <button className="secondary compact" type="button" onClick={() => setProjectModalMode("edit")}>
                      <Pencil size={16} />
                      编辑
                    </button>
                    <button className="secondary compact" type="button" onClick={() => updateProjectStatus(selectedProject.id, "archived")}>
                      <Archive size={16} />
                      归档
                    </button>
                    <button
                      className="secondary compact"
                      type="button"
                      onClick={() => {
                        setTaskFilters({ projectId: selectedProject.id, status: "", type: "", schedule: "" });
                        setView("tasks");
                      }}
                    >
                      查看任务
                    </button>
                    <button className="iconButton danger" type="button" onClick={() => deleteProject(selectedProject.id)} title="删除项目" aria-label="删除项目">
                      <Trash2 size={16} />
                    </button>
                  </div>
                ) : null}
              </div>
              {selectedProject ? (
                <div className="detailGrid">
                  {projectModalMode === "edit" ? (
                    <div className="modalBackdrop" role="presentation" onMouseDown={() => setProjectModalMode(null)}>
                      <div
                        className="panel projectMaintenance modalShell projectFormModal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="project-edit-title"
                        onMouseDown={(event) => event.stopPropagation()}
                      >
                    <div className="panelHead">
                      <div>
                        <h2 id="project-edit-title">编辑项目</h2>
                        <p>维护项目名称和描述。</p>
                      </div>
                      <button className="iconButton" type="button" onClick={() => setProjectModalMode(null)} title="关闭" aria-label="关闭项目编辑">
                        <X size={18} />
                      </button>
                    </div>
                    <h3>基础信息</h3>
                    <div className="formStack">
                      <input
                        value={projectEditForm.name}
                        onChange={(event) => setProjectEditForm({ ...projectEditForm, name: event.target.value })}
                        placeholder="项目名称"
                      />
                      <textarea
                        className="smallTextarea"
                        value={projectEditForm.description}
                        onChange={(event) => setProjectEditForm({ ...projectEditForm, description: event.target.value })}
                        placeholder="项目描述"
                      />
                      <button className="primary compact" type="button" onClick={saveProjectEdit} disabled={loading === "edit-project"}>
                        {loading === "edit-project" ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
                        保存项目信息
                      </button>
                    </div>
                      </div>
                    </div>
                  ) : null}
                  <div>
                    <h3>关联任务</h3>
                    <div className="tableList compactList">
                      {selectedProjectTasks.map((task) => (
                        <article className="miniRow" key={task.id}>
                          <strong>{task.title}</strong>
                          <span>
                            {statusLabels[task.status]} / 下次推进 {task.next_action_date}
                            {task.due_date ? ` / 截止 ${task.due_date}` : ""}
                          </span>
                        </article>
                      ))}
                      {!selectedProjectTasks.length ? <p className="empty">这个项目还没有任务。</p> : null}
                    </div>
                  </div>
                  <div>
                    <h3>最近任务进度</h3>
                    <div className="tableList compactList">
                      {taskProgresses
                        .filter((progress) => progress.project_id === selectedProject.id)
                        .slice(0, 5)
                        .map((progress) => (
                          <article className="miniRow" key={progress.id}>
                            <strong>{progress.progress_date} / {progress.task_title}</strong>
                            <span>{progress.content}</span>
                          </article>
                        ))}
                      {!taskProgresses.some((progress) => progress.project_id === selectedProject.id) ? <p className="empty">还没有任务进度记录。</p> : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {view === "reports" ? (
          <section className="reportWorkspace">
            <div className="panel">
              <div className="panelHead">
                <div>
                  <h2>生成报告</h2>
                  <p>日报按单日生成，周报默认按自然周生成。</p>
                </div>
              </div>
              <div className="formStack">
                <div className="reportModeGrid">
                  <label className="fieldLabel">
                    日报日期
                    <input
                      type="date"
                      value={reportRange.startDate}
                      onChange={(event) => setReportRange({ ...reportRange, startDate: event.target.value, endDate: event.target.value })}
                    />
                  </label>
                  <button className="primary compact" type="button" onClick={() => generateManagedReport("daily")} disabled={loading === "generate-daily"}>
                    {loading === "generate-daily" ? <Loader2 className="spin" size={16} /> : <FileText size={16} />}
                    生成日报
                  </button>
                </div>
                <div className="reportModeGrid">
                  <label className="fieldLabel">
                    周报开始
                    <input
                      type="date"
                      value={reportRange.weekStartDate}
                      onChange={(event) => {
                        const startDate = event.target.value;
                        const end = new Date(`${startDate}T00:00:00+08:00`);
                        end.setDate(end.getDate() + 6);
                        setReportRange({
                          ...reportRange,
                          weekStartDate: startDate,
                          weekEndDate: end.toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" }),
                        });
                      }}
                    />
                  </label>
                  <label className="fieldLabel">
                    周报结束
                    <input
                      type="date"
                      value={reportRange.weekEndDate}
                      onChange={(event) => setReportRange({ ...reportRange, weekEndDate: event.target.value })}
                    />
                  </label>
                  <button className="primary compact" type="button" onClick={() => generateManagedReport("weekly")} disabled={loading === "generate-weekly"}>
                    {loading === "generate-weekly" ? <Loader2 className="spin" size={16} /> : <FileText size={16} />}
                    生成周报
                  </button>
                </div>
              </div>
            </div>

            <div className="panel reportEditPanel">
              <div className="panelHead">
                <div>
                  <h2>报告编辑</h2>
                  <p>
                    {report
                      ? `${selectedReportId ? "编辑已有" : "新生成"}${reportTypeLabels[activeReportType]} / ${draftReportRange.startDate} 至 ${draftReportRange.endDate}`
                      : "生成或打开报告后可编辑保存。"}
                  </p>
                </div>
                <div className="reportActions">
                  <button
                    className="iconButton"
                    type="button"
                    onClick={() => navigator.clipboard.writeText(reportContent)}
                    disabled={!reportContent}
                    title="复制报告"
                    aria-label="复制报告"
                  >
                    <Clipboard size={17} />
                  </button>
                  <button className="primary compact" type="button" onClick={saveReport} disabled={!report || loading === "save-report"}>
                    {loading === "save-report" ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
                    {selectedReportId ? "更新" : "保存"}
                  </button>
                </div>
              </div>
              <input
                className="titleInput"
                value={report?.title ?? ""}
                onChange={(event) => setReport((current) => (current ? { ...current, title: event.target.value } : current))}
                placeholder="报告标题"
              />
              <textarea
                className="reportEditor tall"
                value={reportContent}
                onChange={(event) => setReportContent(event.target.value)}
                placeholder="报告内容会显示在这里。"
              />
            </div>

            <div className="panel listPanel reportHistoryPanel">
              <div className="panelHead">
                <div>
                  <h2>历史报告</h2>
                  <p>{reports.length ? `${reports.length} 份报告` : "还没有保存过的报告。"}</p>
                </div>
                <button
                  className="secondary compact"
                  type="button"
                  onClick={() => setReportFilters({ type: "", startDate: "", endDate: "" })}
                >
                  <RefreshCcw size={16} />
                  重置
                </button>
              </div>
              <div className="filters reportFilters">
                <select value={reportFilters.type} onChange={(event) => setReportFilters({ ...reportFilters, type: event.target.value as "" | ReportType })}>
                  <option value="">全部类型</option>
                  <option value="daily">日报</option>
                  <option value="weekly">周报</option>
                </select>
                <input type="date" value={reportFilters.startDate} onChange={(event) => setReportFilters({ ...reportFilters, startDate: event.target.value })} />
                <input type="date" value={reportFilters.endDate} onChange={(event) => setReportFilters({ ...reportFilters, endDate: event.target.value })} />
              </div>
              <div className="tableList">
                {reports.map((item) => (
                  <article className="listRow reportManageRow" key={item.id}>
                    <div>
                      <strong>{item.title}</strong>
                      <p>
                        {reportTypeLabels[item.type]} / {item.start_date} 至 {item.end_date} /{" "}
                        {new Date(item.created_at).toLocaleString("zh-CN", { hour12: false })}
                      </p>
                    </div>
                    <button className="secondary compact" type="button" onClick={() => openReport(item)}>
                      打开
                    </button>
                    <button className="iconButton danger" type="button" onClick={() => deleteReport(item.id)} title="删除报告" aria-label="删除报告">
                      <Trash2 size={16} />
                    </button>
                  </article>
                ))}
                {!reports.length ? <p className="empty">记录一些工作内容后，就可以生成并保存报告。</p> : null}
              </div>
            </div>
          </section>
        ) : null}

        {view === "settings" ? (
          <section className="settingsLayout">
            <div className="panel settingsPanel aiSettingsPanel">
              <div className="panelHead">
                <div>
                  <h2>AI 配置</h2>
                  <p>配置会保存到后端本地 `.env`，页面只显示脱敏 Key。</p>
                </div>
                <span className={aiSettings?.configured ? "statusPill on" : "statusPill"}>
                  {aiSettings?.configured ? "AI 已启用" : "本地兜底"}
                </span>
              </div>
              <div className="formStack">
                <label className="fieldLabel">
                  API Key
                  <input
                    value={aiForm.apiKey}
                    onChange={(event) => setAiForm({ ...aiForm, apiKey: event.target.value })}
                    placeholder={aiSettings?.apiKeyMasked ? `当前：${aiSettings.apiKeyMasked}` : "未配置，留空则继续使用本地兜底"}
                    type="password"
                  />
                </label>
                <label className="fieldLabel">
                  Base URL
                  <input
                    value={aiForm.baseUrl}
                    onChange={(event) => setAiForm({ ...aiForm, baseUrl: event.target.value })}
                    placeholder="兼容 OpenAI 时可留空，其他服务填写 base URL"
                  />
                </label>
                <label className="fieldLabel">
                  模型
                  <input value={aiForm.model} onChange={(event) => setAiForm({ ...aiForm, model: event.target.value })} placeholder="gpt-4.1-mini" />
                </label>
                <div className="actions leftActions">
                  <button className="primary" type="button" onClick={saveAiSettings} disabled={loading === "save-ai-settings"}>
                    {loading === "save-ai-settings" ? <Loader2 className="spin" size={18} /> : <Check size={18} />}
                    保存配置
                  </button>
                  <button className="secondary" type="button" onClick={clearAiKey} disabled={loading === "clear-ai-key"}>
                    <RefreshCcw size={18} />
                    清空 Key
                  </button>
                </div>
              </div>
            </div>

            <div className="panel settingsPanel runtimePanel">
              <div className="panelHead">
                <div>
                  <h2>运行状态</h2>
                  <p>这些信息用于确认当前本地服务和 AI 模式。</p>
                </div>
              </div>
              <div className="settingsGrid">
                <span>后端地址</span>
                <strong>{process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000"}</strong>
                <span>数据库</span>
                <strong>personal_assistant</strong>
                <span>AI 模式</span>
                <strong>{aiSettings?.mode === "openai-compatible" ? "OpenAI 兼容接口" : "本地兜底解析与报告生成"}</strong>
                <span>模型</span>
                <strong>{aiSettings?.model ?? "加载中"}</strong>
                <span>Base URL</span>
                <strong>{aiSettings?.baseUrl || "默认 OpenAI 地址"}</strong>
              </div>
            </div>
          </section>
        ) : null}
        </div>
      </section>
    </main>
  );
}
