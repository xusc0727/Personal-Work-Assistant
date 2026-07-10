const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";

type ApiEnvelope<T> = {
  data: T;
  error: { code: string; message: string } | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const payload = (await response.json()) as ApiEnvelope<T>;
  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "请求失败");
  }
  return payload.data;
}

export type TaskStatus = "todo" | "doing" | "done" | "blocked" | "cancelled";
export type TaskType = "plan" | "progress" | "issue" | "meeting" | "temporary";
export type Priority = "low" | "medium" | "high";

export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "paused" | "done" | "archived";
  created_at: string;
  updated_at: string;
};

export type ProjectStatus = Project["status"];

export type Task = {
  id: string;
  title: string;
  project_id: string;
  project_name: string;
  type: TaskType;
  status: TaskStatus;
  priority: Priority;
  work_date: string;
  start_date: string | null;
  due_date: string | null;
  next_action_date: string;
  completed_at: string | null;
  note: string | null;
  source_log_id: string | null;
  created_at: string;
  updated_at: string;
};

export type Candidate = {
  title: string;
  projectName: string;
  type: TaskType;
  status: TaskStatus;
  priority: Priority;
  workDate: string;
  startDate?: string | null;
  dueDate?: string | null;
  nextActionDate?: string | null;
  note: string | null;
};

export type WorkLog = {
  id: string;
  raw_input: string;
  work_date: string;
  parsed_task_ids: string[] | null;
  created_at: string;
};

export type TaskProgress = {
  id: string;
  task_id: string;
  task_title: string;
  project_id: string;
  project_name: string;
  progress_date: string;
  content: string;
  status_after: TaskStatus | null;
  next_action_date: string | null;
  created_at: string;
  updated_at: string;
};

export type GeneratedReport = {
  title: string;
  content: string;
};

export type Report = {
  id: string;
  type: "daily" | "weekly";
  start_date: string;
  end_date: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
};

export type ReportType = Report["type"];

export type AiSettings = {
  configured: boolean;
  apiKeyMasked: string | null;
  baseUrl: string | null;
  model: string;
  mode: "openai-compatible" | "local-fallback";
};

export type TaskFilters = {
  date?: string;
  startDate?: string;
  endDate?: string;
  projectId?: string;
  status?: TaskStatus;
  type?: TaskType;
};

function taskQuery(filters: TaskFilters = {}) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const query = params.toString();
  return query ? `?${query}` : "";
}

export const api = {
  listProjects: () => request<Project[]>("/api/projects"),
  createProject: (payload: { name: string; description?: string | null }) =>
    request<Project>("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProject: (projectId: string, payload: { name?: string; description?: string | null; status?: ProjectStatus }) =>
    request<Project>(`/api/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteProject: (projectId: string) =>
    request<{ deleted: boolean }>(`/api/projects/${projectId}`, {
      method: "DELETE",
    }),
  listTasks: (filters: string | TaskFilters) => {
    if (typeof filters === "string") return request<Task[]>(`/api/tasks?date=${filters}`);
    return request<Task[]>(`/api/tasks${taskQuery(filters)}`);
  },
  createTask: (payload: {
    title: string;
    projectId?: string;
    type: TaskType;
    status: TaskStatus;
    priority: Priority;
    workDate: string;
    startDate?: string | null;
    dueDate?: string | null;
    nextActionDate?: string | null;
    note?: string | null;
  }) =>
    request<Task>("/api/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTask: (
    taskId: string,
    payload: Partial<{
      title: string;
      projectId: string;
      type: TaskType;
      status: TaskStatus;
      priority: Priority;
      workDate: string;
      startDate: string | null;
      dueDate: string | null;
      nextActionDate: string | null;
      note: string | null;
    }>,
  ) =>
    request<Task>(`/api/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteTask: (taskId: string) =>
    request<{ deleted: boolean }>(`/api/tasks/${taskId}`, {
      method: "DELETE",
    }),
  listTaskProgresses: (filters: { date?: string; startDate?: string; endDate?: string; taskId?: string; projectId?: string } = {}) =>
    request<TaskProgress[]>(`/api/task-progresses${taskQuery(filters)}`),
  createTaskProgress: (
    taskId: string,
    payload: { progressDate: string; content: string; statusAfter?: TaskStatus | null; nextActionDate?: string | null },
  ) =>
    request<TaskProgress>(`/api/tasks/${taskId}/progresses`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateTaskProgress: (
    progressId: string,
    payload: Partial<{ progressDate: string; content: string; statusAfter: TaskStatus | null; nextActionDate: string | null }>,
  ) =>
    request<TaskProgress>(`/api/task-progresses/${progressId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteTaskProgress: (progressId: string) =>
    request<{ deleted: boolean }>(`/api/task-progresses/${progressId}`, {
      method: "DELETE",
    }),
  parseWorklog: (rawInput: string, workDate: string) =>
    request<{ candidates: Candidate[] }>("/api/ai/parse-worklog", {
      method: "POST",
      body: JSON.stringify({ rawInput, workDate }),
    }),
  saveWorklog: (rawInput: string, workDate: string, tasks: Candidate[]) =>
    request<{ workLogId: string; taskIds: string[] }>("/api/worklogs", {
      method: "POST",
      body: JSON.stringify({
        rawInput,
        workDate,
        tasks: tasks.map((task) => ({
          title: task.title,
          projectName: task.projectName,
          type: task.type,
          status: task.status,
          priority: task.priority,
          workDate: task.workDate,
          startDate: task.startDate || null,
          dueDate: task.dueDate || null,
          nextActionDate: task.nextActionDate || null,
          note: task.note,
        })),
      }),
    }),
  listWorklogs: (filters: { date?: string; startDate?: string; endDate?: string } = {}) => {
    const params = new URLSearchParams();
    if (filters.date) params.set("date", filters.date);
    if (filters.startDate) params.set("startDate", filters.startDate);
    if (filters.endDate) params.set("endDate", filters.endDate);
    const query = params.toString();
    return request<WorkLog[]>(`/api/worklogs${query ? `?${query}` : ""}`);
  },
  updateTaskStatus: (taskId: string, status: TaskStatus) =>
    request<Task>(`/api/tasks/${taskId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  generateReport: (type: ReportType, startDate: string, endDate: string) =>
    request<GeneratedReport>("/api/reports/generate", {
      method: "POST",
      body: JSON.stringify({ type, startDate, endDate }),
    }),
  saveReport: (type: ReportType, startDate: string, endDate: string, report: GeneratedReport) =>
    request<Report>("/api/reports", {
      method: "POST",
      body: JSON.stringify({ type, startDate, endDate, title: report.title, content: report.content }),
    }),
  updateReport: (reportId: string, payload: { title?: string; content?: string }) =>
    request<Report>(`/api/reports/${reportId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteReport: (reportId: string) =>
    request<{ deleted: boolean }>(`/api/reports/${reportId}`, {
      method: "DELETE",
    }),
  listReports: (filters: { type?: ReportType; startDate?: string; endDate?: string } = {}) => {
    const params = new URLSearchParams();
    if (filters.type) params.set("type", filters.type);
    if (filters.startDate) params.set("startDate", filters.startDate);
    if (filters.endDate) params.set("endDate", filters.endDate);
    const query = params.toString();
    return request<Report[]>(`/api/reports${query ? `?${query}` : ""}`);
  },
  getAiSettings: () => request<AiSettings>("/api/settings/ai"),
  updateAiSettings: (payload: { apiKey?: string; baseUrl?: string; model?: string }) =>
    request<AiSettings>("/api/settings/ai", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
};
