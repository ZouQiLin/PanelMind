import React, { useEffect, useState } from "react";

export default function ProjectManagerModal({
  projectName,
  cabinets,
  activeCabIdx,
  p,
  onSaveToDisk,
  onLoadProjectData,
  onImportFileClick,
  onExportFile,
  onNewBlank,
  notice,
  onClose,
}) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");

  const refresh = async () => {
    setLoading(true);
    try {
      const r = await fetch("/projects");
      if (r.ok) setList(await r.json());
    } catch {
      notice("获取本地工程列表失败");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const handleSaveNow = async () => {
    setBusyId("__save__");
    try {
      await onSaveToDisk(false);
      await refresh();
    } finally {
      setBusyId("");
    }
  };

  const handleOpenDisk = async (pid) => {
    setBusyId(pid);
    try {
      const r = await fetch(`/projects/${encodeURIComponent(pid)}`);
      if (!r.ok) throw new Error();
      const raw = await r.json();
      onLoadProjectData(raw);
      notice(`已从本机工程库载入「${raw.projectName || pid}」`);
      onClose();
    } catch {
      notice("读取工程文件失败");
    } finally {
      setBusyId("");
    }
  };

  const handleDeleteDisk = async (pid, title) => {
    if (!confirm(`确定删除本机磁盘工程「${title}」？`)) return;
    setBusyId(pid);
    try {
      const r = await fetch("/projects/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pid }),
      });
      if (!r.ok) throw new Error();
      await refresh();
      notice(`已移除磁盘工程「${title}」`);
    } catch {
      notice("删除工程失败");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="audit opt-panel">
      <div className="modal-head">
        <div className="modal-title-row">
          <h3>本机工程库（磁盘持久化 + 自动备份）</h3>
          <button className="modal-close" onClick={onClose}>关闭</button>
        </div>
        <div className="modal-actions">
          <button className="save" disabled={busyId === "__save__"} onClick={handleSaveNow}>
            {busyId === "__save__" ? "落盘中..." : "立即保存并生成备份"}
          </button>
          <button onClick={onExportFile}>导出 .panelmind</button>
          <button onClick={onImportFileClick}>导入 .panelmind</button>
          <button onClick={onNewBlank}>新建空白</button>
        </div>
      </div>
      <div className="opt-card">
        <b>当前活动项目：{projectName}</b>
        <p>
          包含 {cabinets.length} 台控制柜（当前正在编辑：{p.name} · {p.width}×{p.height}×{p.depth} mm）。
          系统每 1.5 秒自动落盘至工作区 <code>projects/</code> 目录并在 <code>projects/backups/</code> 自动留存历史备份，彻底避免浏览器缓存清理导致丢图。
        </p>
      </div>
      <div className="opt-card">
        <b>工作区已保存工程列表（{list.length} 个）</b>
        {loading ? (
          <p>正在扫描 projects/ 目录...</p>
        ) : list.length === 0 ? (
          <p>暂无已落盘工程，点击上方「立即保存并生成备份」即可写入磁盘。</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {list.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "6px 10px",
                  border: "1px solid var(--line)",
                  borderRadius: 6,
                  background: item.projectName === projectName ? "rgba(13,148,136,0.08)" : "transparent",
                }}
              >
                <div>
                  <b>{item.projectName}</b>
                  <span style={{ marginLeft: 8, fontSize: 12, opacity: 0.75 }}>
                    {item.cabinetCount} 台柜 · {(item.sizeBytes / 1024).toFixed(1)} KB · 更新于 {item.updatedAt.replace("T", " ")}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    className="opt-apply"
                    disabled={busyId === item.id}
                    onClick={() => handleOpenDisk(item.id)}
                  >
                    打开切换
                  </button>
                  <button
                    className="cab-del"
                    disabled={busyId === item.id}
                    onClick={() => handleDeleteDisk(item.id, item.projectName)}
                  >
                    删除
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
