export async function sendVerificationEmailBrevo(params: {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  toName: string;
  verificationUrl: string;
}): Promise<{ messageId?: string }> {
  const htmlContent = `
  <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; background:#fefdfc; padding:32px 16px; color:#25221e;">
    <div style="max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e4e4e4; border-radius:14px; padding:28px;">
      <p style="margin:0 0 8px; font-size:13px; font-weight:600; color:#d63826;">BelajarYuk</p>
      <h1 style="margin:0 0 12px; font-size:22px; line-height:1.3; color:#25221e;">Verifikasi Alamat Email Kamu</h1>
      <p style="margin:0 0 16px; font-size:15px; line-height:1.65; color:#4a4743;">
        Halo ${params.toName || 'Peserta'}, terima kasih sudah mendaftar di BelajarYuk. Klik tombol di bawah ini untuk memverifikasi email dan mulai mengerjakan Tryout CAT CPNS SKD 2026.
      </p>
      <div style="margin:24px 0;">
        <a href="${params.verificationUrl}" style="display:inline-block; background:#d63826; color:#ffffff; text-decoration:none; font-weight:600; font-size:15px; padding:12px 22px; border-radius:10px;">
          Verifikasi Email Sekarang
        </a>
      </div>
      <p style="margin:0 0 8px; font-size:13px; color:#625f5c;">
        Jika tombol tidak berfungsi, salin dan buka tautan berikut di browser kamu:
      </p>
      <p style="margin:0 0 18px; font-size:12px; word-break:break-all; color:#0f66ae;">
        ${params.verificationUrl}
      </p>
      <hr style="border:none; border-top:1px solid #e4e4e4; margin:20px 0;" />
      <p style="margin:0; font-size:12px; color:#625f5c;">
        Jika kamu tidak merasa mendaftar di BelajarYuk, abaikan email ini.
      </p>
    </div>
  </div>`;

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': params.apiKey.trim(),
    },
    body: JSON.stringify({
      sender: {
        name: params.fromName || 'BelajarYuk',
        email: params.fromEmail.trim(),
      },
      to: [
        {
          email: params.toEmail.trim(),
          name: params.toName || params.toEmail,
        },
      ],
      subject: 'Verifikasi Email Akun BelajarYuk',
      htmlContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Brevo menolak pengiriman (${res.status}): ${errText}`);
  }

  return (await res.json().catch(() => ({}))) as { messageId?: string };
}

export async function sendPasswordResetEmailBrevo(params: {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  toEmail: string;
  toName: string;
  resetUrl: string;
}): Promise<{ messageId?: string }> {
  const htmlContent = `
  <div style="font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif; background:#fefdfc; padding:32px 16px; color:#25221e;">
    <div style="max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e4e4e4; border-radius:14px; padding:28px;">
      <p style="margin:0 0 8px; font-size:13px; font-weight:600; color:#d63826;">BelajarYuk</p>
      <h1 style="margin:0 0 12px; font-size:22px; line-height:1.3; color:#25221e;">Atur Ulang Kata Sandi</h1>
      <p style="margin:0 0 16px; font-size:15px; line-height:1.65; color:#4a4743;">
        Halo ${params.toName || 'Peserta'}, kami menerima permintaan untuk mengatur ulang kata sandi akun BelajarYuk kamu. Klik tombol di bawah ini untuk membuat kata sandi baru.
      </p>
      <div style="margin:24px 0;">
        <a href="${params.resetUrl}" style="display:inline-block; background:#d63826; color:#ffffff; text-decoration:none; font-weight:600; font-size:15px; padding:12px 22px; border-radius:10px;">
          Buat Kata Sandi Baru
        </a>
      </div>
      <p style="margin:0 0 8px; font-size:13px; color:#625f5c;">
        Jika tombol tidak berfungsi, salin dan buka tautan berikut di browser kamu:
      </p>
      <p style="margin:0 0 18px; font-size:12px; word-break:break-all; color:#0f66ae;">
        ${params.resetUrl}
      </p>
      <hr style="border:none; border-top:1px solid #e4e4e4; margin:20px 0;" />
      <p style="margin:0; font-size:12px; color:#625f5c;">
        Tautan ini berlaku terbatas. Jika kamu tidak meminta reset kata sandi, abaikan email ini.
      </p>
    </div>
  </div>`;

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': params.apiKey.trim(),
    },
    body: JSON.stringify({
      sender: {
        name: params.fromName || 'BelajarYuk',
        email: params.fromEmail.trim(),
      },
      to: [
        {
          email: params.toEmail.trim(),
          name: params.toName || params.toEmail,
        },
      ],
      subject: 'Reset Kata Sandi Akun BelajarYuk',
      htmlContent,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Brevo menolak pengiriman reset password (${res.status}): ${errText}`);
  }

  return (await res.json().catch(() => ({}))) as { messageId?: string };
}
