"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { edgeTypeById, statusLabel } from "@/domain/registry";
import type { ProjectModel } from "@/domain/project";
import { mountGraph } from "./canvas";
import "./showcase.css";

const nav = [
  ["overview", "项目概览"],
  ["explore", "图谱体验"],
  ["architecture", "技术架构"],
  ["results", "项目成果"],
  ["history", "演变历程"],
];
function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}
function hash() {
  return location.hash;
}
function identifier(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}
const route = (view: string, id: string) => "#" + view + "/" + encodeURIComponent(id);
const relation = (type: string) => edgeTypeById(type)?.label ?? type;
type Item = ProjectModel["nodes"][number];

function Tools() {
  return (
    <div className="tools">
      <button id="plane" className="tiny" aria-label="切换平面与空间">
        3D
      </button>
      <button id="less" aria-label="缩小">
        −
      </button>
      <button id="more" aria-label="放大">
        +
      </button>
      <button id="reset" aria-label="复位">
        ⟲
      </button>
    </div>
  );
}
function Graph({ model, chosen }: { model: ProjectModel; chosen: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const { nodes, edges } = model,
    root = nodes[0],
    node = nodes[chosen];
  const scene = (
    <div className="scene">
      <canvas id="network" aria-label="项目关系图，点选节点或拖动探索" />
      <div className="labels" />
      {node && <Tools />}
    </div>
  );
  useEffect(() => mountGraph(ref.current!, model, chosen, filter), [model, chosen, filter]);
  if (!node)
    return (
      <div ref={ref}>
        <div className="hero">
          <div className="intro">
            <div className="eyebrow">
              {root.id === "hublink" ? "个人工作图谱" : statusLabel(root.status) || "项目"}
            </div>
            <h1 className={root.title.length < 10 ? "original" : ""}>{root.title}</h1>
            <p>{(root.summary || root.outcome || root.body).slice(0, 150)}</p>
            <div className="row">
              <a className="btn primary" href="#explore">
                探索图谱　→
              </a>
              <a className="btn" href="#architecture">
                技术架构
              </a>
            </div>
          </div>
          {scene}
        </div>
        <div className="foot">
          <div className="facts">
            <span>
              <b>{nodes.length}</b> 节点
            </span>
            <span>
              <b>{edges.length}</b> 关系
            </span>
            <span>
              <b>{model.views.length}</b> 预设视图
            </span>
          </div>
          <span className="muted">点击节点深入，拖动探索</span>
          <Tools />
        </div>
      </div>
    );
  const links = edges.filter(([a, b, t]) => (a === chosen || b === chosen) && (!filter || filter === t));
  const matches = nodes.filter((n) =>
    [n.title, n.summary, n.body, n.id].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <div ref={ref}>
      <div className="row split sep">
        <div className="switch">
          {["", ...new Set(edges.map((e) => e[2]))].map((type) => (
            <button key={type} className={filter === type ? "on" : ""} onClick={() => setFilter(type)}>
              {type ? relation(type) : "全部关系"}
            </button>
          ))}
        </div>
        <a
          className="link"
          href="#explore"
          onClick={() => {
            setFilter("");
            setQuery("");
          }}
        >
          回到中心 ⤴
        </a>
      </div>
      <div className="stage">
        {scene}
        <aside className="box">
          <input
            type="search"
            aria-label="搜索节点"
            placeholder="搜索节点或文件名"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query.trim() ? (
            matches.length ? (
              matches.map((n) => (
                <a key={n.id} className="item" href={route("explore", n.id)} onClick={() => setQuery("")}>
                  {n.title}
                  <small>{n.kind}</small>
                </a>
              ))
            ) : (
              <p>找不到该节点</p>
            )
          ) : (
            <>
              <h2>{node.title}</h2>
              <p>{node.summary}</p>
              <a className="link" href={route("architecture", node.id)}>
                深入阅读 →
              </a>
              <div className="row split sep">
                <small>直接关系 · {links.length}</small>
                <small>→ 指向　← 来自</small>
              </div>
              {links.map(([a, b, type, label], i) => {
                const other = nodes[a === chosen ? b : a];
                return (
                  <a key={i} className="item" href={route("explore", other.id)}>
                    <small>{a === chosen ? relation(type) + " →" : "← " + relation(type)}</small>
                    <span>
                      {other.title}
                      {label && <small> · {label}</small>}
                    </span>
                    ↗
                  </a>
                );
              })}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
function Sources({ node }: { node: Item }) {
  return (
    <div className="row">
      {node.link && (
        <a className="link" target="_blank" rel="noreferrer" href={node.link}>
          来源 ↗
        </a>
      )}
      {node.links.map((l, i) => (
        <a key={i} className="link" href={l.url} target="_blank" rel="noreferrer">
          {l.label} ↗
        </a>
      ))}
    </div>
  );
}

function Flow({ model, starts, start }: { model: ProjectModel; starts: number[]; start: number }) {
  const sequence = [start];
  const visited = new Set<number>();
  function walk(i: number) {
    if (visited.has(i)) return;
    visited.add(i);
    for (const [a, b, t] of model.edges) {
      if (a !== i || t !== "step" || visited.has(b)) continue;
      if (model.nodes[i].id === "hublink.app.actions") {
        const route = model.nodes[start].id;
        const dest = model.nodes[b].id;
        if (route === "hublink.write" && ["hublink.lib.github", "hublink.domain.graph"].includes(dest)) continue;
        if (route === "hublink.pull" && ["hublink.domain.schema"].includes(dest)) continue;
      }
      sequence.push(b);
      walk(b);
    }
  }
  walk(start);
  if (model.nodes[start].id === "hublink.pull")
    sequence.sort(
      (a, b) =>
        Number(model.nodes[a].id === "hublink.db.store") - Number(model.nodes[b].id === "hublink.db.store"),
    );
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const end = current === sequence.length - 1;
  useEffect(() => {
    if (!playing || end) return;
    const timer = setTimeout(() => setCurrent((i) => i + 1), 2800);
    return () => clearTimeout(timer);
  }, [playing, end, current]);
  const node = model.nodes[sequence[current]];
  function go(i: number) {
    setCurrent(i);
    setPlaying(false);
  }
  return (
    <>
      <div className="switch">
        {starts.map((i) => (
          <a
            key={i}
            className={"btn " + (i === start ? "on" : "")}
            href={route("architecture/flow", model.nodes[i].id)}
          >
            {model.nodes[i].title}
          </a>
        ))}
      </div>
      <div className="steps" style={{ flexWrap: "wrap" }}>
        {sequence.map((n, i) => (
          <button key={n} className={i === current ? "on" : ""} onClick={() => go(i)}>
            {model.nodes[n].title}
          </button>
        ))}
      </div>
      <div className="box proof">
        <small>
          {current + 1} / {sequence.length}　·　图中登记的步骤顺序
        </small>
        <h2>{node.title}</h2>
        <p>{node.summary}</p>
        <a className="link" href={route("architecture", node.id)}>
          查看实现 →
        </a>
      </div>
      <div className="row sep">
        <button className="btn" disabled={!current} onClick={() => go(current - 1)}>
          上一步
        </button>
        <button
          className="btn primary"
          onClick={() => {
            if (end) setCurrent(0);
            setPlaying(end || !playing);
          }}
        >
          {end ? "重新播放" : playing ? "暂停" : "▷ 播放"}
        </button>
        <button disabled={end} className="btn" onClick={() => go(current + 1)}>
          下一步
        </button>
      </div>
    </>
  );
}
function Architecture({ model, part, step }: { model: ProjectModel; part: string; step: string }) {
  const { nodes, edges } = model;
  const index = Math.max(
      0,
      nodes.findIndex((n) => n.id === part),
    ),
    node = nodes[index];
  const starts = [
    ...new Set(
      edges
        .filter(([a, , t]) => t === "step" && !edges.some(([, b, k]) => b === a && k === "step"))
        .map((e) => e[0]),
    ),
  ];
  const start = starts.find((i) => nodes[i].id === step) ?? starts[0];
  const children = edges.filter(([a]) => a === index);
  const parent = edges.find(([, b, t]) => b === index && t === "contains")?.[0];
  return (
    <div className="pad">
      <div className="crumb">
        <a href="#architecture">系统全貌</a>
        {!!parent && <a href={route("architecture", nodes[parent].id)}> / {nodes[parent].title}</a>}
        <span> / {part === "flow" ? "运行过程" : node.title}</span>
      </div>
      {part === "flow" && start !== undefined ? (
        <Flow key={start} model={model} starts={starts} start={start} />
      ) : (
        <>
          <div className="row split">
            <h1>{index ? node.title : "系统如何运作"}</h1>
            {starts.length > 0 && (
              <a className="btn" href="#architecture/flow">
                ▷ 运行过程
              </a>
            )}
          </div>
          <p>{node.summary}</p>
          {node.body && <p style={{ whiteSpace: "pre-line" }}>{node.body}</p>}
          <Sources node={node} />
          <div className="trio sep">
            {children.map(([, b, t, label], i) => {
              const child = nodes[b];
              return (
                <a className="unit" key={i} href={route("architecture", child.id)}>
                  <i>↗</i>
                  <small>
                    {relation(t)} · {child.kind}
                  </small>
                  <strong>{child.title}</strong>
                  <small>{label || child.summary}</small>
                </a>
              );
            })}
          </div>
          <div className="row sep">
            <a className="btn" href={route("explore", node.id)}>
              在图中定位
            </a>
            {index > 0 && (
              <a className="link" href="#architecture">
                返回全貌 ↑
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
function Results({ model }: { model: ProjectModel }) {
  const [example, setExample] = useState(false);
  const [hidden, setHidden] = useState(false);
  const root = model.nodes[0];
  const hide = model.edges.find(([a]) => a === 0)?.[1] ?? 1;
  const products = new Set(model.edges.filter((e) => e[2] === "produced").map((e) => e[1]));
  const outcomes = model.nodes.filter(
    (n, i) =>
      products.has(i) || n.outcome || ["entry", "contribution"].includes(n.type) || /^优势[：:]/.test(n.title),
  );
  return (
    <div className="pad">
      <h1>项目成果</h1>
      <div className="switch">
        <button className={example ? "" : "on"} onClick={() => setExample(false)}>
          工作与产出
        </button>
        {model.nodes.length > 1 && (
          <button className={example ? "on" : ""} onClick={() => setExample(true)}>
            公开范围实验
          </button>
        )}
      </div>
      {example ? (
        <div className="cols sep">
          <div>
            <h2>隐藏一项内容，关联边一起消失</h2>
            <p>用当前项目的真实关系模拟一次可见性变化。公开图只保留两端同时公开的连接。</p>
            <button className="btn" onClick={() => setHidden(!hidden)}>
              {hidden ? "恢复" : "隐藏"} {model.nodes[hide].title}
            </button>
          </div>
          <div className="box result">
            <div className="big">{model.nodes.length - Number(hidden)} 节点</div>
            <h2>{model.edges.filter(([a, b]) => !hidden || (a !== hide && b !== hide)).length} 条关系</h2>
            <small>仅在浏览器预演</small>
          </div>
        </div>
      ) : (
        <>
          <div className="cols sep">
            <div>
              <h2>{root.title}</h2>
              <p>{root.role && "角色 · " + root.role}</p>
              <p>{root.outcome || root.summary}</p>
              <Sources node={root} />
            </div>
            <div className="box">
              <h3>继续阅读</h3>
              {outcomes
                .filter((n) => n !== root)
                .map((n) => (
                  <a key={n.id} className="item" href={route("architecture", n.id)}>
                    <span>
                      {n.title}
                      <br />
                      <small>{n.outcome || n.summary}</small>
                    </span>
                    →
                  </a>
                ))}
              <a className="item" href="#explore">
                {model.nodes.length} 个节点 · {model.edges.length} 条关系 →
              </a>
              <a className="item" href="/framework">
                {model.views.length} 种预设阅读方式 →
              </a>
            </div>
          </div>
          {root.id === "hublink" && (
            <div className="trio sep">
              {model.nodes
                .filter((n) => ["hublink.release", "hublink.publication", "hublink.showcase"].includes(n.id))
                .map((n) => (
                  <a className="unit" key={n.id} href={route("architecture", n.id)}>
                    <i>↗</i>
                    <strong>{n.title}</strong>
                    <small>{n.body}</small>
                  </a>
                ))}
            </div>
          )}
          {root.id === "hublink" && (
            <div className="notice">
              本地原型 ·
              支持语料核对、图谱录入和版本发布。单机运行需要持久磁盘，正式部署还需验证访问控制和备份恢复。
            </div>
          )}
        </>
      )}
    </div>
  );
}
function History({ model, id }: { model: ProjectModel; id: string }) {
  const index = model.history[+id] ? +id : 0;
  const item = model.history[index];
  return (
    <div className="pad">
      <h1>项目演变</h1>
      <div className="timeline sep">
        <div>
          {model.history.map((h, i) => (
            <button className={i === index ? "on" : ""} key={i} onClick={() => (location.hash = "history/" + i)}>
              <small>{h.date}</small>
              {h.name}
            </button>
          ))}
        </div>
        <div className="box proof">
          <div className="mono">{item.date}</div>
          <h2 className="sep">{item.title}</h2>
          <p>{item.body}</p>
          {item.url && (
            <a className="link" href={item.url} target="_blank" rel="noreferrer">
              查看依据 ↗
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
export function Showcase({ model }: { model: ProjectModel }) {
  const fragment = useSyncExternalStore(subscribe, hash, () => "");
  const [key, part = "", step = ""] = fragment.slice(1).split("/").map(identifier);
  const links = nav.filter(([view]) => view !== "history" || model.history.length);
  const view = links.some(([v]) => v === key) ? key : "overview";
  const chosen =
    view === "explore"
      ? Math.max(
          0,
          model.nodes.findIndex((n) => n.id === part),
        )
      : -1;
  return (
    <div className="project-shell" data-version={model.version}>
      <header>
        <div className="bound top">
          <a className="brand" href="/projects">
            <span className="mark" />
            Hublink
          </a>
          <nav>
            {links.map(([id, label]) => (
              <a key={id} href={"#" + id} className={view === id ? "on" : ""}>
                {label}
              </a>
            ))}
          </nav>
          {model.link ? (
            <a className="hub" href={model.link} target="_blank" rel="noreferrer">
              {model.link.startsWith("https://github.com/") ? "GitHub" : "项目链接"} ↗
            </a>
          ) : (
            <a className="hub" href="/resume">
              简历 ↗
            </a>
          )}
        </div>
      </header>
      <main className="bound">
        {(view === "overview" || view === "explore") && <Graph key={view} model={model} chosen={chosen} />}
        {view === "architecture" && <Architecture model={model} part={part} step={step} />}
        {view === "results" && <Results model={model} />}
        {view === "history" && <History model={model} id={part} />}
      </main>
    </div>
  );
}
