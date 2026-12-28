// Kapatıldı. Eski sürüm bu fonksiyonla e-postayı doğrulamadan hesap açıyordu; başkasının adresiyle
// üye olunabiliyordu. Yeni uygulama Supabase'in kendi kaydını ve e-posta kodunu kullanır.
const headers = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve((req) =>
  req.method === 'OPTIONS'
    ? new Response('ok', { headers })
    : new Response(JSON.stringify({ error: 'Üye olmak için uygulamayı güncelle.' }), { headers }),
);
