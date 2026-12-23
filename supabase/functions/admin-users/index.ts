// import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
// const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
// const reply = (body: unknown, status=200) => new Response(JSON.stringify(body), {status,headers:{...cors,'Content-Type':'application/json'}});
// Deno.serve(async req => {
//  if(req.method==='OPTIONS') return new Response('ok',{headers:cors});
//  if(req.method!=='POST') return reply({error:'Method not allowed'},405);
//  const url=Deno.env.get('SUPABASE_URL')!, anon=Deno.env.get('SUPABASE_ANON_KEY')!, service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
//  const callerClient=createClient(url,anon,{global:{headers:{Authorization:req.headers.get('Authorization')||''}}});
//  const {data:{user:caller},error:authError}=await callerClient.auth.getUser();
//  if(authError||!caller) return reply({error:'Bạn cần đăng nhập.'},401);
//  const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
//  const {data:callerProfile}=await admin.from('profiles').select('role').eq('id',caller.id).single();
//  if(callerProfile?.role!=='admin') return reply({error:'Chỉ Admin được quản lý tài khoản.'},403);
//  const body=await req.json();
//  if(body.action==='list'){
//   const {data:profiles,error}=await admin.from('profiles').select('id,full_name,role,created_at').order('created_at');
//   if(error) return reply({error:error.message},400);
//   const {data:authUsers,error:usersError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
//   if(usersError) return reply({error:usersError.message},400);
//   const emails=new Map(authUsers.users.map(u=>[u.id,u.email]));
//   return reply({users:(profiles||[]).map(p=>({...p,email:emails.get(p.id)||''}))});
//  }
//  if(body.action==='create'){
//   const email=String(body.email||'').trim().toLowerCase(), password=String(body.password||''), full_name=String(body.name||'').trim(), role=String(body.role||'employee');
//   if(!email||password.length<8||!full_name||!['admin','employee','viewer'].includes(role)) return reply({error:'Thông tin không hợp lệ. Mật khẩu tối thiểu 8 ký tự.'},400);
//   const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{full_name}});
//   if(error) return reply({error:error.message},400);
//   const {error:profileError}=await admin.from('profiles').upsert({id:data.user.id,full_name,role});
//   if(profileError){await admin.auth.admin.deleteUser(data.user.id);return reply({error:profileError.message},400);}
//   return reply({user:{id:data.user.id,email,full_name,role}});
//  }
//  if(body.action==='delete'){
//   const userId=String(body.user_id||'');
//   if(!userId||userId===caller.id) return reply({error:'Không thể xóa chính tài khoản đang đăng nhập.'},400);
//   const {data:target}=await admin.from('profiles').select('role').eq('id',userId).single();
//   if(!target) return reply({error:'Không tìm thấy tài khoản.'},404);
//   if(target.role==='admin'){
//    const {count}=await admin.from('profiles').select('*',{count:'exact',head:true}).eq('role','admin');
//    if((count||0)<=1) return reply({error:'Không thể xóa Admin cuối cùng.'},400);
//   }
//   const {error}=await admin.auth.admin.deleteUser(userId);
//   if(error) return reply({error:error.message},400);
//   return reply({success:true});
//  }
//  return reply({error:'Action không hợp lệ.'},400);
// });

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }

  if (req.method !== "POST") {
    return reply({ error: "Method not allowed" }, 405);
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const callerClient = createClient(url, anon, {
    global: {
      headers: {
        Authorization: req.headers.get("Authorization") || "",
      },
    },
  });

  const {
    data: { user: caller },
    error: authError,
  } = await callerClient.auth.getUser();

  if (authError || !caller) {
    return reply({ error: "Bạn cần đăng nhập." }, 401);
  }

  const admin = createClient(url, service, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { data: callerProfile } = await admin
    .from("profiles")
    .select("role")
    .eq("id", caller.id)
    .single();

  if (callerProfile?.role !== "admin") {
    return reply({ error: "Chỉ Admin được quản lý tài khoản." }, 403);
  }

  const body = await req.json();

  if (body.action === "list") {
    const { data: profiles, error } = await admin
      .from("profiles")
      .select("id, full_name, role, created_at")
      .order("created_at");

    if (error) return reply({ error: error.message }, 400);

    const { data: authUsers, error: usersError } =
      await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (usersError) return reply({ error: usersError.message }, 400);

    const emails = new Map(authUsers.users.map((u) => [u.id, u.email]));

    return reply({
      users: (profiles || []).map((p) => ({
        ...p,
        email: emails.get(p.id) || "",
      })),
    });
  }

  if (body.action === "create") {
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");
    const full_name = String(body.name || "").trim();

    // Tất cả tài khoản tạo mới đều mặc định là Employee.
    const role = "employee";

    if (!email || password.length < 8 || !full_name) {
      return reply(
        {
          error: "Thông tin không hợp lệ. Mật khẩu tối thiểu 8 ký tự.",
        },
        400,
      );
    }

    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name },
    });

    if (error) return reply({ error: error.message }, 400);

    const { error: profileError } = await admin.from("profiles").upsert({
      id: data.user.id,
      full_name,
      role,
    });

    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return reply({ error: profileError.message }, 400);
    }

    return reply({
      user: {
        id: data.user.id,
        email,
        full_name,
        role,
      },
    });
  }

  if (body.action === "delete") {
    const userId = String(body.user_id || "");

    if (!userId || userId === caller.id) {
      return reply(
        {
          error: "Không thể xóa chính tài khoản đang đăng nhập.",
        },
        400,
      );
    }

    const { data: target } = await admin
      .from("profiles")
      .select("role")
      .eq("id", userId)
      .single();

    if (!target) {
      return reply({ error: "Không tìm thấy tài khoản." }, 404);
    }

    if (target.role === "admin") {
      const { count } = await admin
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("role", "admin");

      if ((count || 0) <= 1) {
        return reply({ error: "Không thể xóa Admin cuối cùng." }, 400);
      }
    }

    const { error } = await admin.auth.admin.deleteUser(userId);

    if (error) return reply({ error: error.message }, 400);

    return reply({ success: true });
  }

  return reply({ error: "Action không hợp lệ." }, 400);
});
