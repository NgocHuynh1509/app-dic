import { useEffect, useState } from "react";
import "./UpdateNotice.css";

export default function UpdateNotice() {
  const [s, setS] = useState<UpdaterStatus>({ state: "idle" });

  useEffect(() => {
    const u = window.updater;
    if (!u) return; // chạy trên trình duyệt (npm run dev)
    u.get().then((v) => v && setS(v));
    return u.onStatus((v) => setS((prev) => ({ ...prev, ...v })));
  }, []);

  const u = window.updater;
  if (!u) return null;

  if (s.state === "available")
    return (
      <div className="update-notice">
        Có phiên bản mới {s.version}
        <button onClick={() => u.download()}>Tải về</button>
      </div>
    );
  if (s.state === "downloading")
    return <div className="update-notice">Đang tải bản cập nhật… {s.percent ?? 0}%</div>;
  if (s.state === "downloaded")
    return (
      <div className="update-notice update-notice--ready">
        Đã tải xong bản {s.version}. Lưu dữ liệu đo trước khi cập nhật.
        <button onClick={() => u.install()}>Khởi động lại &amp; cập nhật</button>
      </div>
    );
  if (s.state === "error")
    return (
      <div className="update-notice update-notice--error">
        Không cập nhật được: {s.message}
        <button onClick={() => u.check()}>Thử lại</button>
      </div>
    );
  return null;
}