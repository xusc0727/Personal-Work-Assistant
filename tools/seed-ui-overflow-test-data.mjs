const API_BASE_URL = process.env.API_BASE_URL ?? "http://127.0.0.1:8000";
const TEST_DATE = "2026-07-08";
const WEEK_START = "2026-07-06";
const WEEK_END = "2026-07-12";
const MARK = "LOOP布局压力测试";

async function request(path, init) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const payload = await response.json();
  if (!response.ok || payload.error) {
    throw new Error(`${path}: ${payload.error?.message ?? response.statusText}`);
  }
  return payload.data;
}

async function ensureProject(name, description) {
  const projects = await request("/api/projects");
  const found = projects.find((project) => project.name === name);
  if (found) return found;
  return request("/api/projects", {
    method: "POST",
    body: JSON.stringify({ name, description }),
  });
}

async function ensureTask(existingTitles, payload) {
  if (existingTitles.has(payload.title)) return null;
  const task = await request("/api/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  existingTitles.add(payload.title);
  return task;
}

async function ensureReport(existingTitles, payload) {
  if (existingTitles.has(payload.title)) return null;
  const report = await request("/api/reports", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  existingTitles.add(payload.title);
  return report;
}

async function main() {
  const projects = [];
  for (const name of [
    "驾驶舱改版",
    "日报自动化",
    "项目治理",
    "临时响应",
    "数据质量",
    "项目卡片-01",
    "项目卡片-02",
    "项目卡片-03",
    "项目卡片-04",
    "项目卡片-05",
    "项目卡片-06",
    "项目卡片-07",
    "项目卡片-08",
    "项目卡片-09",
    "项目卡片-10",
    "项目卡片-11",
    "项目卡片-12",
    "项目卡片-13",
    "项目卡片-14",
    "项目卡片-15",
    "项目卡片-16",
    "项目卡片-17",
    "项目卡片-18",
    "项目卡片-19",
    "项目卡片-20",
  ]) {
    projects.push(await ensureProject(`${MARK}-${name}`, `用于验证 ${name} 模块长内容显示。`));
  }

  const currentTasks = await request(`/api/tasks?startDate=${WEEK_START}&endDate=${WEEK_END}`);
  const existingTaskTitles = new Set(currentTasks.map((task) => task.title));
  const statuses = ["todo", "doing", "done", "blocked", "cancelled"];
  const types = ["plan", "progress", "issue", "meeting", "temporary"];
  const priorities = ["low", "medium", "high"];
  let createdTasks = 0;

  for (let index = 1; index <= 45; index += 1) {
    const task = await ensureTask(existingTaskTitles, {
      title: `${MARK}-今日任务-${String(index).padStart(2, "0")}`,
      projectId: projects[index % projects.length].id,
      type: types[index % types.length],
      status: statuses[index % statuses.length],
      priority: priorities[index % priorities.length],
      workDate: TEST_DATE,
      note: `这是今日工作台任务列表压力测试数据 ${index}，用于确认任务很多时只在任务面板内部滚动。`,
    });
    if (task) createdTasks += 1;
  }

  for (let day = 6; day <= 12; day += 1) {
    const date = `2026-07-${String(day).padStart(2, "0")}`;
    for (let index = 1; index <= 8; index += 1) {
      const task = await ensureTask(existingTaskTitles, {
        title: `${MARK}-周历任务-${date}-${index}`,
        projectId: projects[(day + index) % projects.length].id,
        type: types[(day + index) % types.length],
        status: statuses[(day + index) % statuses.length],
        priority: priorities[(day + index) % priorities.length],
        workDate: date,
        note: "用于验证本周日历切换和任务管理视图的长列表表现。",
      });
      if (task) createdTasks += 1;
    }
  }

  const worklogs = await request(`/api/worklogs?startDate=${WEEK_START}&endDate=${WEEK_END}`);
  const existingLogs = new Set(worklogs.map((log) => log.raw_input));
  let createdWorklogs = 0;
  for (let index = 1; index <= 12; index += 1) {
    const rawInput = `${MARK}-原始记录-${index}: 完成一个长内容测试点，补充一个阻塞风险，并记录一次项目同步。`;
    if (existingLogs.has(rawInput)) continue;
    await request("/api/worklogs", {
      method: "POST",
      body: JSON.stringify({
        rawInput,
        workDate: TEST_DATE,
        tasks: [
          {
            title: `${MARK}-工作日志派生-${index}-进展`,
            projectName: projects[index % projects.length].name,
            type: "progress",
            status: "doing",
            priority: "medium",
            workDate: TEST_DATE,
            note: "由工作日志测试数据生成。",
          },
          {
            title: `${MARK}-工作日志派生-${index}-风险`,
            projectName: projects[(index + 1) % projects.length].name,
            type: "issue",
            status: "blocked",
            priority: "high",
            workDate: TEST_DATE,
            note: "用于验证阻塞任务统计和报告生成。",
          },
        ],
      }),
    });
    createdWorklogs += 1;
  }

  const reports = await request(`/api/reports?startDate=${WEEK_START}&endDate=${WEEK_END}`);
  const existingReportTitles = new Set(reports.map((report) => report.title));
  let createdReports = 0;
  for (let index = 1; index <= 18; index += 1) {
    const type = index % 3 === 0 ? "weekly" : "daily";
    const title = `${MARK}-${type === "daily" ? "日报" : "周报"}-${String(index).padStart(2, "0")}`;
    const report = await ensureReport(existingReportTitles, {
      type,
      startDate: type === "daily" ? TEST_DATE : WEEK_START,
      endDate: type === "daily" ? TEST_DATE : WEEK_END,
      title,
      content: [
        `# ${title}`,
        "",
        "## 已完成",
        "- 创建任务列表长内容测试数据。",
        "- 验证报告列表和报告编辑区域在单屏布局内的滚动行为。",
        "",
        "## 风险",
        "- 当内容持续增长时，应保持面板内部滚动，不允许页面整体被撑高。",
      ].join("\n"),
    });
    if (report) createdReports += 1;
  }

  console.log(
    JSON.stringify(
      {
        marker: MARK,
        projects: projects.length,
        createdTasks,
        createdWorklogs,
        createdReports,
        date: TEST_DATE,
        week: `${WEEK_START}~${WEEK_END}`,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
