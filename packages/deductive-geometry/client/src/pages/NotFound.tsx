export function NotFoundBody({ message = "找不到這個頁面。" }: { message?: string }) {
  return (
    <div className="card card-pad" style={{ maxWidth: 520, margin: "24px auto", textAlign: "center" }}>
      <p className="eyebrow" style={{ color: "var(--coral)" }}>
        404 · Not Found
      </p>
      <h1 className="display-3" style={{ marginTop: 10 }}>
        AB ∥ CD — 但此頁不存在
      </h1>
      <p className="small" style={{ marginTop: 10 }}>
        {message}
      </p>
      <a className="btn btn-solid btn-sm" style={{ marginTop: 18 }} href="#/">
        返回幾何工作室 →
      </a>
    </div>
  );
}

export default function NotFound() {
  return (
    <div className="wrap" style={{ paddingTop: 40 }}>
      <NotFoundBody />
    </div>
  );
}
