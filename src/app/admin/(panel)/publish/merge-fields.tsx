"use client";
import { useState } from "react";
type Fields = { title: string; summary: string; body: string };
export function MergeFields({
  id,
  incoming,
  existingId,
  options,
}: {
  id: string;
  incoming: Fields;
  existingId?: string;
  options: (Fields & { id: string })[];
}) {
  const fixed = options.find((n) => n.id === existingId);
  const [target, setTarget] = useState(fixed?.id || "");
  const old = options.find((n) => n.id === target);
  return (
    <div className="grid gap-2 text-sm">
      <select
        className="border p-2"
        name={"merge." + id}
        value={target}
        disabled={!!fixed}
        onChange={(e) => setTarget(e.target.value)}
        aria-label="合并目标"
      >
        <option value="">新建个人节点</option>
        {options.map((n) => (
          <option value={n.id} key={n.id}>
            合并至 {n.title} · {n.id}
          </option>
        ))}
      </select>
      {old ? (
        <div key={old.id}>
          {(["title", "summary", "body"] as const).map(
            (field) =>
              old[field] !== incoming[field] && (
                <label className="block break-words p-1" key={field}>
                  <input name={"use." + id + "." + field} type="checkbox" /> 采用候选
                  {{ title: "标题", summary: "摘要", body: "正文" }[field]}
                  <br />
                  原值　{old[field] || "空"}
                  <br />
                  候选　{incoming[field] || "空"}
                </label>
              ),
          )}
          <p>仅覆盖勾选的文字字段，其余保留。个人贡献合并后需再次核对归属。</p>
        </div>
      ) : (
        <p>{incoming.summary}</p>
      )}
    </div>
  );
}
