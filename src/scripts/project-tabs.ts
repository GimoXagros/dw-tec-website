export function initProjectTabs() {
  const root = document.querySelector<HTMLElement>(".project-records");
  const tablist = root?.querySelector<HTMLElement>(".project-tabs");
  if (!root || !tablist || root.dataset.tabsReady) return;
  const tabs = [...tablist.querySelectorAll<HTMLAnchorElement>("a")];
  const panels = [...root.querySelectorAll<HTMLElement>(".project-panel")];
  root.dataset.tabsReady = "true";
  tablist.setAttribute("role", "tablist");
  tabs.forEach((tab, index) => {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panels[index].id);
    panels[index].setAttribute("role", "tabpanel");
    panels[index].setAttribute("aria-labelledby", tab.id);
    panels[index].tabIndex = 0;
    initRecordFilter(panels[index]);
  });
  function select(index: number, updateHash = false) {
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (updateHash) history.replaceState(null, "", tabs[index].hash);
  }
  function fromHash() {
    const index = tabs.findIndex((tab) => tab.hash === location.hash);
    select(Math.max(index, 0));
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", (event) => {
      event.preventDefault();
      select(index, true);
    });
    tab.addEventListener("keydown", (event) => {
      let next = index;
      if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      else if (event.key === " ") {
        event.preventDefault();
        select(index, true);
        return;
      } else return;
      event.preventDefault();
      select(next, true);
      tabs[next].focus();
    });
  });
  window.addEventListener("hashchange", fromHash);
  fromHash();
}

function initRecordFilter(panel: HTMLElement) {
  const filter = panel.querySelector<HTMLElement>(".record-filter");
  const input = filter?.querySelector("input");
  const year = filter?.querySelector("select");
  const reset = filter?.querySelector("button");
  const status = panel.querySelector<HTMLElement>(".filter-status");
  if (!filter || !input || !year || !reset || !status) return;
  const ko = document.documentElement.lang === "ko";
  const groups = [...panel.querySelectorAll<HTMLElement>(".project-table-wrap")].map((wrap) => ({
    wrap,
    heading: wrap.previousElementSibling,
    rows: [...wrap.querySelectorAll<HTMLTableRowElement>("tbody tr")].map((row) => ({
      row,
      text: [...row.cells]
        .filter((cell) => !cell.classList.contains("project-amount"))
        .map((cell) => cell.textContent)
        .join(" ")
        .toLowerCase(),
    })),
  }));
  const update = () => {
    const terms = input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const { wrap, heading, rows } of groups) {
      const before = count;
      for (const { row, text } of rows) {
        row.hidden =
          (year.value !== "" && row.dataset.year !== year.value) ||
          !terms.every((term) => text.includes(term));
        if (!row.hidden) count++;
      }
      wrap.hidden = before === count;
      if (heading instanceof HTMLHeadingElement) heading.hidden = wrap.hidden;
    }
    reset.disabled = !input.value && !year.value;
    status.textContent =
      !terms.length && !year.value
        ? ""
        : count
          ? ko
            ? `검색 결과 ${count}건`
            : `${count} matching ${count === 1 ? "entry" : "entries"}`
          : ko
            ? "검색 결과가 없습니다. 연도나 검색어를 변경해 주세요."
            : "No results. Try another year or search term.";
  };
  input.addEventListener("input", update);
  year.addEventListener("change", update);
  reset.addEventListener("click", () => {
    input.value = "";
    year.value = "";
    update();
    input.focus();
  });
  filter.hidden = false;
  update();
}
