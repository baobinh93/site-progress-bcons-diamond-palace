import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Stage,
  Layer,
  Image as KonvaImage,
  Circle,
  Text,
  Group,
} from "react-konva";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import "./styles.css";

const PLAN_IMAGE = `${import.meta.env.BASE_URL}floorplan-demo.png`;
const PROJECT_ID = import.meta.env.VITE_PROJECT_ID || null;

const PROJECT_LOCATION = "Nhà hàng tiệc cưới Bcons Diamond Palace";

function formatPhotoDate(photo) {
  const dateValue = photo?.created_at || photo?.captured_at;
  if (!dateValue) return "Chưa xác định";
  return new Date(dateValue).toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function downloadStampedPhoto(photo, pin) {
  const url = photo?.url || photo?.image_url;
  if (!url) return;
  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const scale = Math.max(1, canvas.width / 1200);
    const pad = Math.round(22 * scale);
    const fontSize = Math.max(18, Math.round(canvas.width * 0.022));
    const lines = [
      `VỊ TRÍ: ${pin?.title || pin?.code || "Chưa đặt tên"} (${pin?.code || ""})`,
      `NGÀY CHỤP: ${formatPhotoDate(photo)}`,
      `ĐỊA ĐIỂM: ${PROJECT_LOCATION}`,
    ];
    ctx.font = `600 ${fontSize}px Arial, sans-serif`;
    const lineHeight = Math.round(fontSize * 1.45);
    const boxWidth = Math.min(
      canvas.width - pad * 2,
      Math.max(...lines.map((line) => ctx.measureText(line).width)) + pad * 2,
    );
    const boxHeight = lineHeight * lines.length + pad * 1.25;
    const x = pad;
    const y = canvas.height - boxHeight - pad;
    ctx.fillStyle = "rgba(0,0,0,0.66)";
    ctx.beginPath();
    const radius = Math.round(10 * scale);
    ctx.roundRect(x, y, boxWidth, boxHeight, radius);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.shadowColor = "rgba(0,0,0,0.75)";
    ctx.shadowBlur = 3 * scale;
    lines.forEach((line, index) => {
      ctx.fillText(line, x + pad, y + pad * 0.55 + lineHeight * (index + 0.82));
    });
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = objectUrl;
        a.download = `BCons-${pin?.code || "tien-do"}-${Date.now()}.jpg`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(objectUrl);
      },
      "image/jpeg",
      0.94,
    );
  };
  img.onerror = () =>
    window.alert(
      "Không thể tải ảnh để đóng dấu. Vui lòng kiểm tra quyền truy cập ảnh Cloudinary.",
    );
  img.src = url;
}

const roleNames = {
  admin: "Admin",
  employee: "Nhân viên",
  viewer: "Người xem",
};
const demoPins = [
  {
    id: "demo-a01",
    floorplan_id: "demo-1",
    code: "A01",
    title: "Khu vực sân khấu trái",
    x: 0.18,
    y: 0.34,
    photos: [],
  },
  {
    id: "demo-a02",
    floorplan_id: "demo-1",
    code: "A02",
    title: "Khu vực trung tâm",
    x: 0.49,
    y: 0.48,
    photos: [],
  },
  {
    id: "demo-a03",
    floorplan_id: "demo-1",
    code: "A03",
    title: "Khu vực sân khấu phải",
    x: 0.79,
    y: 0.38,
    photos: [],
  },
];
function usePlanImage(src) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    img.onload = () => setImage(img);
  }, [src]);
  return image;
}
function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [mapReady, setMapReady] = useState(!isSupabaseConfigured);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [floor, setFloor] = useState(1);
  const [floorplans, setFloorplans] = useState([]);
  const [pinsByFloor, setPinsByFloor] = useState(
    isSupabaseConfigured ? { 1: [], 2: [] } : { 1: demoPins, 2: [] },
  );
  const [selectedId, setSelectedId] = useState(demoPins[0].id);
  const [adding, setAdding] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [stageSize, setStageSize] = useState({ width: 800, height: 540 });
  const [isMobile, setIsMobile] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [showUsers, setShowUsers] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [users, setUsers] = useState([]);
  const [newUser, setNewUser] = useState({
    email: "",
    password: "",
    name: "",
    role: "employee",
  });
  const [photoPreview, setPhotoPreview] = useState(null);
  const [editingPinTitle, setEditingPinTitle] = useState(false);
  const [pinTitleDraft, setPinTitleDraft] = useState("");
  const stageRef = useRef(null);
  const wrapRef = useRef(null);
  const creatingPinRef = useRef(false);
  const lastPinTapRef = useRef(0);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 800px)");
    const updateMobile = () => setIsMobile(mediaQuery.matches);
    updateMobile();
    mediaQuery.addEventListener?.("change", updateMobile);
    return () => mediaQuery.removeEventListener?.("change", updateMobile);
  }, []);

  const image = usePlanImage(floorplans[floor - 1]?.image_url || PLAN_IMAGE);
  const role = profile?.role || "guest";
  const canEdit = role === "admin" || role === "employee";
  const isAdmin = role === "admin";
  const pins = pinsByFloor[floor] || [];
  const selectedPin = pins.find((p) => p.id === selectedId) || null;

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      if (data.session) {
        setAuthReady(false);
        setMapReady(false);
      } else {
        setProfile(null);
        setAuthReady(true);
        setMapReady(true);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, next) => {
        setSession(next);
        if (next) {
          // Reset readiness immediately; profile/map must finish loading after login.
          setAuthReady(false);
          setMapReady(false);
        } else {
          setProfile(null);
          setAuthReady(true);
          setMapReady(true);
        }
      },
    );
    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured || !session?.user) return;
    let alive = true;
    setAuthReady(false);
    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, role")
        .eq("id", session.user.id)
        .single();
      if (!alive) return;
      if (error) setNotice("Không tải được hồ sơ: " + error.message);
      setProfile(data || null);
      setAuthReady(true);
    })();
    return () => {
      alive = false;
    };
  }, [session]);
  useEffect(() => {
    // Public read: load floorplans, pins and photos for guests as well as signed-in users.
    // Supabase RLS must separately allow anon SELECT on these read-only tables.
    if (!isSupabaseConfigured) return;
    let alive = true;
    setMapReady(false);
    (async () => {
      try {
        const [{ data: fp, error: fpErr }, { data: project }] =
          await Promise.all([
            supabase.from("floorplans").select("*").order("sort_order"),
            supabase.from("projects").select("id").limit(1).maybeSingle(),
          ]);
        if (!alive) return;
        if (fpErr) {
          setNotice("Lỗi tải mặt bằng: " + fpErr.message);
          return;
        }
        setFloorplans(fp || []);
        const projectId = PROJECT_ID || project?.id;
        if (projectId) {
          const { data: rows, error } = await supabase
            .from("pins")
            .select("*, photos(*)")
            .order("created_at", { ascending: true });
          if (!alive) return;
          if (error) {
            setNotice("Lỗi tải Pin: " + error.message);
            return;
          }
          const map = { 1: [], 2: [] };
          (fp || []).forEach((f, i) => {
            map[i + 1] = (rows || [])
              .filter((pin) => pin.floorplan_id === f.id)
              .map((pin) => ({
                ...pin,
                x: Number(pin.x),
                y: Number(pin.y),
                code: pin.code,
                photos: (pin.photos || [])
                  .map((photo) => ({
                    ...photo,
                    url: photo.image_url,
                    author_name: photo.uploaded_by_name || "Thành viên",
                  }))
                  .sort(
                    (a, b) =>
                      new Date(b.created_at || 0) - new Date(a.created_at || 0),
                  ),
              }));
          });
          setPinsByFloor(map);
          setSelectedId(map[1]?.[0]?.id || null);
        }
      } catch (error) {
        if (alive) setNotice("Lỗi tải dữ liệu bản đồ: " + error.message);
      } finally {
        if (alive) setMapReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [session]);
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;

    const updateStageSize = () => {
      const element = wrapRef.current;
      if (!element) return;

      const mobile = window.matchMedia("(max-width: 800px)").matches;
      const containerWidth = Math.round(element.getBoundingClientRect().width);
      const height = mobile
        ? Math.round(element.getBoundingClientRect().height)
        : Math.max(330, Math.min(650, containerWidth * 0.68));
      // On phones, keep the drawing wider than the viewport so it can be
      // explored with a real horizontal scrollbar instead of shrinking to fit.
      const width = mobile ? Math.max(containerWidth, 800) : containerWidth;

      if (containerWidth <= 0 || width <= 0 || height <= 0) return;

      setStageSize((current) => {
        const next = {
          width: Math.max(1, width),
          height: Math.max(1, height),
        };
        return current.width === next.width && current.height === next.height
          ? current
          : next;
      });
    };

    const observer = new ResizeObserver(updateStageSize);
    observer.observe(wrap);
    window.addEventListener("resize", updateStageSize);
    window.addEventListener("orientationchange", updateStageSize);
    updateStageSize();

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateStageSize);
      window.removeEventListener("orientationchange", updateStageSize);
    };
  }, [image]);

  const fitted = useMemo(() => {
    if (!image) return { width: stageSize.width, height: stageSize.height };
    const inset = isMobile ? 10 : 0;
    const availableWidth = Math.max(1, stageSize.width - inset * 2);
    const availableHeight = Math.max(1, stageSize.height - inset * 2);
    const ratio = Math.min(
      availableWidth / image.width,
      availableHeight / image.height,
    );
    return { width: image.width * ratio, height: image.height * ratio };
  }, [image, stageSize, isMobile]);
  const imageX = (stageSize.width - fitted.width) / 2;
  const imageY = (stageSize.height - fitted.height) / 2;
  const currentFloor = floorplans[floor - 1];

  async function signIn(e) {
    e.preventDefault();
    setLoginError("");
    setBusy(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword,
    });

    setBusy(false);

    if (error) {
      setLoginError(error.message);
    } else {
      setShowLogin(false);
      setLoginPassword("");
    }
  }
  async function signOut() {
    await supabase.auth.signOut();
    setProfile(null);
    setSession(null);
    setShowUsers(false);
  }
  async function updatePinList(next) {
    setPinsByFloor((prev) => ({ ...prev, [floor]: next }));
  }
  async function handleStageClick(e) {
    if (!adding || !canEdit || !image) return;
    const now = Date.now();
    if (creatingPinRef.current || now - lastPinTapRef.current < 500) return;
    lastPinTapRef.current = now;
    creatingPinRef.current = true;

    try {
      if (isSupabaseConfigured && session && !currentFloor?.id) {
        setNotice(
          "Chưa có bản ghi mặt bằng trong Supabase. Hãy chạy file migration SQL.",
        );
        return;
      }
      const p = e.target.getStage().getPointerPosition();
      const x = (p.x - pan.x - imageX * zoom) / (fitted.width * zoom);
      const y = (p.y - pan.y - imageY * zoom) / (fitted.height * zoom);
      if (x < 0 || x > 1 || y < 0 || y > 1) return;

      // Lấy số lớn nhất đã dùng trên mặt bằng này để mã mới không bị trùng
      // hoặc thay đổi khi xóa một Pin cũ.
      const highestPinNumber = pins.reduce((highest, pin) => {
        const match = String(pin.code || "").match(/(\d+)$/);
        return match ? Math.max(highest, Number(match[1])) : highest;
      }, 0);
      const code = `P${String(highestPinNumber + 1).padStart(2, "0")}`;

      if (isSupabaseConfigured && session && currentFloor?.id) {
        const { data, error } = await supabase
          .from("pins")
          .insert({
            floorplan_id: currentFloor.id,
            code,
            title: `Vị trí ${code}`,
            x,
            y,
            created_by: session.user.id,
          })
          .select("*, photos(*)")
          .single();
        if (error) {
          setNotice("Không tạo được Pin: " + error.message);
          return;
        }
        updatePinList([
          ...pins,
          { ...data, x: Number(data.x), y: Number(data.y), photos: [] },
        ]);
        setSelectedId(data.id);
      } else {
        const pin = {
          id: crypto.randomUUID(),
          code,
          title: `Vị trí ${code}`,
          x,
          y,
          photos: [],
        };
        updatePinList([...pins, pin]);
        setSelectedId(pin.id);
      }
      setAdding(false);
      setNotice(`Đã tạo ${code}`);
    } finally {
      creatingPinRef.current = false;
    }
  }
  function startEditPinTitle() {
    if (!selectedPin || !canEdit) return;
    setPinTitleDraft(selectedPin.title || "");
    setEditingPinTitle(true);
  }
  async function savePinTitle(e) {
    e.preventDefault();
    if (!selectedPin || !canEdit) return;
    const title = pinTitleDraft.trim();
    if (!title) {
      setNotice("Tên Pin không được để trống.");
      return;
    }
    setBusy(true);
    if (isSupabaseConfigured && session) {
      const { error } = await supabase
        .from("pins")
        .update({ title })
        .eq("id", selectedPin.id);
      setBusy(false);
      if (error) {
        setNotice("Không cập nhật được tên Pin: " + error.message);
        return;
      }
    }
    updatePinList(
      pins.map((p) => (p.id === selectedPin.id ? { ...p, title } : p)),
    );
    setEditingPinTitle(false);
    setNotice(`Đã cập nhật tên ${selectedPin.code}.`);
  }
  function cancelEditPinTitle() {
    setEditingPinTitle(false);
    setPinTitleDraft("");
  }
  async function movePin(id, x, y) {
    const nx = Math.max(0, Math.min(1, x)),
      ny = Math.max(0, Math.min(1, y));
    updatePinList(pins.map((p) => (p.id === id ? { ...p, x: nx, y: ny } : p)));
    if (isSupabaseConfigured && session) {
      const { error } = await supabase
        .from("pins")
        .update({ x: nx, y: ny })
        .eq("id", id);
      if (error) setNotice("Không lưu được vị trí Pin: " + error.message);
    }
  }

  async function addPhoto(file) {
    if (!file || !selectedPin || !canEdit) return;

    if (!file.type.startsWith("image/")) {
      setNotice("Vui lòng chọn file ảnh.");
      return;
    }

    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

    if (!cloudName || !uploadPreset) {
      setNotice("Chưa cấu hình Cloudinary trong .env.local.");
      return;
    }

    if (!isSupabaseConfigured || !session) {
      setNotice("Vui lòng đăng nhập để tải ảnh lên.");
      return;
    }

    setBusy(true);

    try {
      // 1. Tải ảnh lên Cloudinary
      const formData = new FormData();
      formData.append("file", file);
      formData.append("upload_preset", uploadPreset);

      const uploadResponse = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        {
          method: "POST",
          body: formData,
        },
      );

      const uploadResult = await uploadResponse.json();

      if (!uploadResponse.ok) {
        throw new Error(
          uploadResult.error?.message || "Không tải được ảnh lên Cloudinary.",
        );
      }

      // 2. Lưu thông tin ảnh vào Supabase
      const { data, error } = await supabase
        .from("photos")
        .insert({
          pin_id: selectedPin.id,
          image_url: uploadResult.secure_url,
          file_name: file.name,
          uploaded_by: session.user.id,
        })
        .select()
        .single();

      if (error) throw error;

      // 3. Cập nhật giao diện
      const photo = {
        ...data,
        url: data.image_url,
        author_name:
          data.uploaded_by_name || profile?.full_name || session.user.email,
      };

      updatePinList(
        pins.map((p) =>
          p.id === selectedPin.id
            ? { ...p, photos: [photo, ...(p.photos || [])] }
            : p,
        ),
      );

      setNotice("Đã tải ảnh lên và lưu thành công.");
    } catch (error) {
      setNotice("Lỗi tải ảnh: " + error.message);
    } finally {
      setBusy(false);
    }
  }

  async function deletePhoto(photo) {
    if (
      !isAdmin ||
      !window.confirm("Xóa ảnh này? Thao tác không thể hoàn tác.")
    )
      return;
    const { error } = await supabase.from("photos").delete().eq("id", photo.id);
    if (error) {
      setNotice("Không xóa được ảnh: " + error.message);
      return;
    }
    updatePinList(
      pins.map((p) =>
        p.id === selectedPin.id
          ? { ...p, photos: p.photos.filter((x) => x.id !== photo.id) }
          : p,
      ),
    );
    setNotice("Đã xóa ảnh.");
  }
  async function deletePin() {
    if (
      !isAdmin ||
      !selectedPin ||
      !window.confirm("Xóa Pin và toàn bộ ảnh liên quan?")
    )
      return;
    const { error } = await supabase
      .from("pins")
      .delete()
      .eq("id", selectedPin.id);
    if (error) {
      setNotice("Không xóa được Pin: " + error.message);
      return;
    }
    updatePinList(pins.filter((p) => p.id !== selectedPin.id));
    setSelectedId(null);
  }
  async function loadUsers() {
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "list" },
    });
    if (error || data?.error) {
      setNotice(error?.message || data.error);
      return;
    }
    setUsers(data.users || []);
    setShowUsers(true);
  }
  async function createUser(e) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "create", ...newUser },
    });
    setBusy(false);
    if (error || data?.error) {
      setNotice(error?.message || data.error);
      return;
    }
    setNewUser({ email: "", password: "", name: "", role: "employee" });
    setNotice("Đã tạo tài khoản " + data.user.email);
    loadUsers();
  }
  async function removeUser(userId) {
    if (
      !window.confirm("Xóa tài khoản này? Người dùng sẽ không thể đăng nhập.")
    )
      return;
    const { data, error } = await supabase.functions.invoke("admin-users", {
      body: { action: "delete", user_id: userId },
    });
    if (error || data?.error) {
      setNotice(error?.message || data.error);
      return;
    }
    setNotice("Đã xóa tài khoản.");
    loadUsers();
  }

  if (isSupabaseConfigured && !authReady)
    return (
      <div className="auth-screen">
        <div className="auth-card">Đang kiểm tra phiên đăng nhập…</div>
      </div>
    );
  if (isSupabaseConfigured && authReady && session && !profile)
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <h2>Tài khoản chưa được cấp quyền</h2>
          <p>Liên hệ Admin để được gán vai trò.</p>
          <button onClick={signOut}>Đăng xuất</button>
        </div>
      </div>
    );
  if (isSupabaseConfigured && session && !mapReady)
    return (
      <div className="auth-screen">
        <div className="auth-card">Đang tải mặt bằng và vị trí Pin…</div>
      </div>
    );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">SP</div>
          <div>
            <strong>SITE PROGRESS</strong>
            <small>Theo dõi tiến độ mặt bằng</small>
          </div>
        </div>
        <div className="account-tools">
          {isSupabaseConfigured ? (
            <>
              {session ? (
                <>
                  <span className="role-chip">
                    {profile?.full_name || session?.user?.email}
                  </span>

                  <button onClick={signOut}>Đăng xuất</button>
                </>
              ) : (
                <button onClick={() => setShowLogin(true)}>Đăng nhập</button>
              )}
            </>
          ) : (
            <span className="demo-tag">CHƯA CẤU HÌNH SUPABASE</span>
          )}
        </div>
      </header>
      <main className="main">
        <div className="heading">
          <div>
            <span className="eyebrow">Bcons Diamond Palace: Team AV</span>
            <h1>Câp nhật tiến độ công trình</h1>
            <p>Xem vị trí và lịch sử hình ảnh cập nhật.</p>
          </div>
        </div>
        <div className="floor-tabs">
          <button
            className={floor === 1 ? "chosen" : ""}
            onClick={() => {
              setFloor(1);
              setSelectedId((pinsByFloor[1] || [])[0]?.id || null);
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            Mặt bằng tầng 02
          </button>
          <button
            className={floor === 2 ? "chosen" : ""}
            onClick={() => {
              setFloor(2);
              setSelectedId((pinsByFloor[2] || [])[0]?.id || null);
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            Mặt bằng tầng 03
          </button>
        </div>
        <section className="workspace">
          <div className="plan-panel">
            <div className="panel-head">
              <div>
                <strong>Sơ đồ mặt bằng</strong>
                <small>{pins.length} vị trí được đánh dấu</small>
              </div>
              <div className="zoom-tools">
                <button onClick={() => setZoom((z) => Math.max(1, z - 0.2))}>
                  −
                </button>
                <span>{Math.round(zoom * 100)}%</span>
                <button onClick={() => setZoom((z) => Math.min(3, z + 0.2))}>
                  +
                </button>
                <button
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                >
                  ↺
                </button>
              </div>
            </div>
            {canEdit && (
              <div className="plan-actions">
                <button
                  className={adding ? "primary selected" : ""}
                  onClick={() => setAdding((v) => !v)}
                >
                  {adding ? "Chạm vào bản vẽ để đặt Pin" : "+ Tạo Pin mới"}
                </button>
                <span>
                  {isMobile
                    ? "Sơ đồ cố định · Chạm Pin để xem ảnh"
                    : "Kéo sơ đồ để di chuyển · Chạm Pin để xem ảnh"}
                </span>
              </div>
            )}
            <div
              className={`canvas-wrap ${adding ? "placing" : ""}`}
              ref={wrapRef}
            >
              <Stage
                ref={stageRef}
                width={stageSize.width}
                height={stageSize.height}
                draggable={!isMobile && !adding}
                x={pan.x}
                y={pan.y}
                scaleX={zoom}
                scaleY={zoom}
                onDragEnd={(e) => setPan({ x: e.target.x(), y: e.target.y() })}
                onClick={handleStageClick}
                onTap={handleStageClick}
              >
                <Layer>
                  {image && (
                    <KonvaImage
                      image={image}
                      x={imageX}
                      y={imageY}
                      width={fitted.width}
                      height={fitted.height}
                      listening={false}
                    />
                  )}
                  {pins.map((pin, i) => (
                    <Group
                      key={pin.id}
                      x={imageX + pin.x * fitted.width}
                      y={imageY + pin.y * fitted.height}
                      draggable={isAdmin && !adding}
                      onClick={(e) => {
                        e.cancelBubble = true;
                        setSelectedId(pin.id);
                      }}
                      onTap={(e) => {
                        e.cancelBubble = true;
                        setSelectedId(pin.id);
                      }}
                      onDragEnd={(e) =>
                        movePin(
                          pin.id,
                          (e.target.x() - imageX) / fitted.width,
                          (e.target.y() - imageY) / fitted.height,
                        )
                      }
                    >
                      <Circle
                        radius={selectedId === pin.id ? 20 : 18}
                        fill={selectedId === pin.id ? "#e66b38" : "#1e7184"}
                        stroke="#fff"
                        strokeWidth={3}
                      />
                      <Text
                        text={pin.code || String(i + 1)}
                        fontSize={9}
                        fontStyle="bold"
                        fill="#fff"
                        width={38}
                        height={38}
                        offsetX={19}
                        offsetY={5}
                        align="center"
                        listening={false}
                      />
                    </Group>
                  ))}
                </Layer>
              </Stage>
              {adding && (
                <div className="placing-hint">Chạm vào vị trí muốn tạo Pin</div>
              )}
            </div>
            <div className="legend">
              <span>
                <i className="dot teal" /> Vị trí
              </span>
              <span>
                <i className="dot orange" /> Đang chọn
              </span>
              <span className="muted">
                Bản vẽ minh họa, không dùng đo kích thước thi công.
              </span>
            </div>
          </div>
          <aside className="detail-panel">
            {selectedPin ? (
              <>
                <div className="detail-title">
                  <div>
                    <span className="eyebrow">CHI TIẾT VỊ TRÍ</span>
                    <h2>{selectedPin.title || "Chưa đặt tên"}</h2>
                    <small
                      style={{
                        display: "block",
                        marginTop: "4px",
                        fontSize: "12px",
                        fontWeight: 500,
                        opacity: 0.7,
                      }}
                    >
                      Mã Pin: {selectedPin.code || selectedPin.id}
                    </small>
                    {editingPinTitle ? (
                      <form className="edit-pin-title" onSubmit={savePinTitle}>
                        <input
                          aria-label="Tên Pin"
                          autoFocus
                          maxLength={120}
                          value={pinTitleDraft}
                          onChange={(e) => setPinTitleDraft(e.target.value)}
                          placeholder="Nhập tên Pin"
                        />
                        <div className="edit-pin-actions">
                          <button
                            className="primary"
                            type="submit"
                            disabled={busy}
                          >
                            {busy ? "Đang lưu…" : "Lưu tên"}
                          </button>
                          <button type="button" onClick={cancelEditPinTitle}>
                            Hủy
                          </button>
                        </div>
                      </form>
                    ) : (
                      <>
                        {canEdit && (
                          <button
                            type="button"
                            className="edit-name-button"
                            onClick={startEditPinTitle}
                          >
                            Sửa tên Pin
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {isAdmin && (
                    <button
                      className="icon-btn"
                      title="Xóa Pin"
                      onClick={deletePin}
                    >
                      ×
                    </button>
                  )}
                </div>
                <div className="timeline-head">
                  <strong>Lịch sử hình ảnh</strong>
                  <span>{(selectedPin.photos || []).length} ảnh</span>
                </div>
                {canEdit && (
                  <div className="upload-box">
                    <label className="upload-button">
                      ＋ Chụp / thêm ảnh
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => {
                          addPhoto(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <small>
                      Ảnh được gắn với Pin và tài khoản đang đăng nhập.
                    </small>
                  </div>
                )}
                <div className="timeline">
                  {(selectedPin.photos || []).length === 0 ? (
                    <div className="empty">
                      <div className="empty-icon">▧</div>
                      <strong>Chưa có ảnh cập nhật</strong>
                      <span>
                        Ảnh mới sẽ xuất hiện tại đây theo thứ tự thời gian.
                      </span>
                    </div>
                  ) : (
                    (selectedPin.photos || [])
                      .slice()
                      .sort(
                        (a, b) =>
                          new Date(b.created_at || 0) -
                          new Date(a.created_at || 0),
                      )
                      .map((photo) => (
                        <article className="photo-card" key={photo.id}>
                          <div className="photo-date">
                            <span className="photo-date-dot" />
                            <strong>{formatPhotoDate(photo)}</strong>
                            <small>NGÀY CHỤP</small>
                          </div>
                          <div className="photo-entry">
                            <button
                              type="button"
                              className="photo-image-button"
                              onClick={() =>
                                setPhotoPreview({ photo, pin: selectedPin })
                              }
                              aria-label="Phóng to ảnh"
                            >
                              <img
                                src={photo.url || photo.image_url}
                                alt={photo.file_name || "Ảnh tiến độ"}
                              />
                              <span className="photo-zoom-hint">
                                Phóng to ảnh
                              </span>
                            </button>
                            <div className="photo-meta">
                              <strong>
                                {photo.author_name ||
                                  photo.uploaded_by_name ||
                                  "Thành viên"}
                              </strong>
                              <div className="photo-actions">
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadStampedPhoto(photo, selectedPin)
                                  }
                                >
                                  <svg
                                    width="14"
                                    height="14"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    xmlns="http://www.w3.org/2000/svg"
                                    aria-hidden="true"
                                  >
                                    <path
                                      d="M8 22.0002H16C18.8284 22.0002 20.2426 22.0002 21.1213 21.1215C22 20.2429 22 18.8286 22 16.0002V15.0002C22 12.1718 22 10.7576 21.1213 9.8789C20.3529 9.11051 19.175 9.01406 17 9.00195M7 9.00195C4.82497 9.01406 3.64706 9.11051 2.87868 9.87889C2 10.7576 2 12.1718 2 15.0002L2 16.0002C2 18.8286 2 20.2429 2.87868 21.1215C3.17848 21.4213 3.54062 21.6188 4 21.749"
                                      stroke="#F2B900"
                                      strokeWidth="1.5"
                                      strokeLinecap="round"
                                    />
                                    <path
                                      d="M12 2L12 15M12 15L9 11.5M12 15L15 11.5"
                                      stroke="#F2B900"
                                      strokeWidth="1.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                </button>
                                {isAdmin && (
                                  <button
                                    className="text-danger"
                                    onClick={() => deletePhoto(photo)}
                                  >
                                    Xóa ảnh
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </article>
                      ))
                  )}
                </div>
              </>
            ) : (
              <div className="empty choose-empty">
                <div className="empty-icon">⌖</div>
                <strong>Chọn một Pin trên mặt bằng</strong>
                <span>
                  {canEdit
                    ? "Hoặc tạo Pin mới để cập nhật."
                    : "Chọn Pin để xem lịch sử ảnh."}
                </span>
              </div>
            )}
          </aside>
        </section>
      </main>
      <footer> Trưởng nhóm AV: Trần Ngọc Bảo Bình</footer>

      {photoPreview && (
        <div
          className="photo-modal-backdrop"
          onClick={() => setPhotoPreview(null)}
        >
          <section className="photo-modal" onClick={(e) => e.stopPropagation()}>
            <div className="photo-modal-head">
              <div>
                <strong>
                  {photoPreview.pin?.title || photoPreview.pin?.code}
                </strong>
                <small>
                  {formatPhotoDate(photoPreview.photo)} · {PROJECT_LOCATION}
                </small>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPhotoPreview(null)}
                aria-label="Đóng ảnh"
              >
                ×
              </button>
            </div>
            <img
              className="photo-modal-image"
              src={photoPreview.photo.url || photoPreview.photo.image_url}
              alt={photoPreview.photo.file_name || "Ảnh tiến độ"}
            />
            <div className="photo-modal-actions">
              <button
                type="button"
                className="primary"
                onClick={() =>
                  downloadStampedPhoto(photoPreview.photo, photoPreview.pin)
                }
              >
                Tải ảnh
              </button>
              <button type="button" onClick={() => setPhotoPreview(null)}>
                Đóng
              </button>
            </div>
          </section>
        </div>
      )}
      {showLogin && (
        <div className="modal-backdrop">
          <form
            className="auth-card"
            onSubmit={async (e) => {
              await signIn(e);
            }}
          >
            <div className="modal-heading">
              <h2>Đăng nhập</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowLogin(false)}
              >
                ×
              </button>
            </div>
            <label>
              Email
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
              />
            </label>
            <label>
              Mật khẩu
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
              />
            </label>
            {loginError && <div className="error-text">{loginError}</div>}
            <button className="primary full" disabled={busy}>
              {busy ? "Đang đăng nhập…" : "Đăng nhập"}
            </button>
            <small>Cần tài khoản liên hệ Bình: 0968547601</small>
          </form>
        </div>
      )}
      {showUsers && (
        <div className="modal-backdrop">
          <section className="users-modal">
            <div className="modal-heading">
              <div>
                <span className="eyebrow">ADMIN</span>
                <h2>Quản lý tài khoản</h2>
              </div>
              <button className="icon-btn" onClick={() => setShowUsers(false)}>
                ×
              </button>
            </div>
            <form className="create-user-form" onSubmit={createUser}>
              <h3>Tạo tài khoản mới</h3>
              <label>
                Họ tên
                <input
                  required
                  value={newUser.name}
                  onChange={(e) =>
                    setNewUser({ ...newUser, name: e.target.value })
                  }
                />
              </label>
              <label>
                Email
                <input
                  type="email"
                  required
                  value={newUser.email}
                  onChange={(e) =>
                    setNewUser({ ...newUser, email: e.target.value })
                  }
                />
              </label>
              <label>
                Mật khẩu (tối thiểu 8 ký tự)
                <input
                  type="password"
                  minLength="8"
                  required
                  value={newUser.password}
                  onChange={(e) =>
                    setNewUser({ ...newUser, password: e.target.value })
                  }
                />
              </label>
              <label>
                Vai trò
                <select
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({ ...newUser, role: e.target.value })
                  }
                >
                  <option value="employee">Nhân viên</option>
                  <option value="viewer">Người xem</option>
                  <option value="admin">Admin</option>
                </select>
              </label>
              <button className="primary" disabled={busy}>
                {busy ? "Đang tạo…" : "Tạo tài khoản"}
              </button>
            </form>
            <div className="user-list">
              <h3>Tài khoản hiện có</h3>
              {users.map((u) => (
                <div className="user-row" key={u.id}>
                  <div>
                    <strong>{u.full_name || u.email}</strong>
                    <small>
                      {u.email} · {roleNames[u.role] || u.role}
                    </small>
                  </div>
                  {u.id !== session?.user?.id && (
                    <button
                      className="text-danger"
                      onClick={() => removeUser(u.id)}
                    >
                      Xóa
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
