import nodemailer from "nodemailer";

export const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const paymentMethodMap = {
  COD: "Thanh toán khi nhận hàng (COD)",
  PAYOS: "Thanh toán qua PayOS (QR / Internet Banking)",
};

function getPaymentLabels(paymentMethod, isPaid) {
  const methodLabel =
    paymentMethodMap[paymentMethod] || "Không xác định / Khác";

  const paymentStatusLabel = isPaid ? "ĐÃ THANH TOÁN" : "CHƯA THANH TOÁN";

  let extraNote = "";

  if (!isPaid && paymentMethod === "COD") {
    extraNote =
      "Vui lòng chuẩn bị tiền mặt và thanh toán cho nhân viên giao hàng khi nhận được đơn hàng.";
  } else if (!isPaid && paymentMethod === "PAYOS") {
    extraNote =
      "Đơn hàng của bạn sẽ được xử lý sau khi hệ thống xác nhận thanh toán qua PayOS.";
  } else if (isPaid) {
    extraNote =
      "Thanh toán của bạn đã được xác nhận. Chúng tôi sẽ sớm xử lý và giao hàng cho bạn.";
  }

  return { methodLabel, paymentStatusLabel, extraNote };
}

/**
 * Gửi mail xác nhận đặt hàng (sau khi tạo đơn thành công)
 * isPaid: 
 *  - COD: thường để false (chưa thanh toán, trả tiền khi nhận hàng)
 *  - PAYOS: false nếu mới tạo link thanh toán, true nếu đã xác nhận thanh toán
 */
export async function sendOrderConfirmationEmail({
  to,
  name,
  orderId,
  totalAmount,
  orderDate,
  paymentMethod = "COD",
  isPaid = false,
}) {
  const formattedTotal =
    typeof totalAmount === "number"
      ? totalAmount.toLocaleString("vi-VN")
      : totalAmount;

  const { methodLabel, paymentStatusLabel, extraNote } = getPaymentLabels(
    paymentMethod,
    isPaid
  );

  const html = `
    <h2>🎉 Xác nhận đặt hàng tại SeaFood Store</h2>
    <p>Xin chào <strong>${name || ""}</strong>,</p>
    <p>Cảm ơn bạn đã đặt hàng tại <strong>SeaFood Store</strong>.</p>
    
    <h3>📦 Thông tin đơn hàng</h3>
    <ul>
      <li><strong>Mã đơn hàng:</strong> #${orderId}</li>
      <li><strong>Ngày đặt:</strong> ${orderDate}</li>
      <li><strong>Tổng tiền:</strong> ${formattedTotal} đ</li>
      <li><strong>Phương thức thanh toán:</strong> ${methodLabel}</li>
    </ul>

    <p>${extraNote}</p>

    <p>Trong trường hợp có bất kỳ thắc mắc nào, bạn vui lòng liên hệ:</p>
    <ul>
      <li>Hotline: <strong>0387 096 071</strong></li>
      <li>Email: <strong>quocduynovem05@gmail.com</strong></li>
    </ul>

    <p>Cảm ơn bạn đã tin tưởng và sử dụng dịch vụ của <strong>SeaFood Store</strong>!</p>
    <br/>
    <p>Trân trọng,<br/>SeaFood Store</p>
    <p><i>Trương Quốc Duy</i></p>
  `;

  await mailer.sendMail({
    from: `"SeaFood Store" <${process.env.SMTP_USER}>`,
    to,
    subject: `Xác nhận đơn hàng #${orderId}`,
    html,
  });
}

/**
 * Gửi mail khi cập nhật trạng thái đơn hàng (Pending / Processing / Completed / Cancelled)
 * isPaid: true nếu đã thanh toán đủ, false nếu chưa.
 */
export const sendOrderStatusUpdateEmail = async ({
  to,
  name,
  orderId,
  status,
  totalAmount,
  orderDate,
  paymentMethod = "COD",
  isPaid = false,
}) => {
  const statusViMap = {
    Pending: "Đang chờ xử lý",
    Processing: "Đang xử lý",
    Completed: "Hoàn thành",
    Cancelled: "Đã huỷ",
  };

  const statusLabel = statusViMap[status] || status;

  const formattedTotal =
    typeof totalAmount === "number"
      ? totalAmount.toLocaleString("vi-VN")
      : totalAmount;

  const { methodLabel, paymentStatusLabel, extraNote } = getPaymentLabels(
    paymentMethod,
    isPaid
  );

  const mailOptions = {
    from: `"SeaFood Store" <${process.env.SMTP_USER}>`,
    to,
    subject: `Cập nhật trạng thái đơn hàng #${orderId} - ${statusLabel}`,
    html: `
      <h2>🔔 Cập nhật trạng thái đơn hàng</h2>
      <p>Xin chào <strong>${name}</strong>,</p>
      <p>Trạng thái đơn hàng của bạn vừa được cập nhật.</p>

      <h3>📦 Thông tin đơn hàng</h3>
      <ul>
        <li><strong>Mã đơn hàng:</strong> #${orderId}</li>
        <li><strong>Ngày đặt:</strong> ${new Date(
          orderDate
        ).toLocaleString("vi-VN")}</li>
        <li><strong>Tổng tiền:</strong> ${formattedTotal} đ</li>
        <li><strong>Trạng thái đơn hàng:</strong> ${statusLabel}</li>
        <li><strong>Phương thức thanh toán:</strong> ${methodLabel}</li>
      </ul>

      <p>${extraNote}</p>

      <p>Nếu bạn có bất kỳ thắc mắc nào, vui lòng liên hệ:</p>
      <ul>
        <li>Hotline: <strong>0387 096 071</strong></li>
        <li>Email: <strong>quocduynovem05@gmail.com</strong></li>
      </ul>

      <p>Trân trọng,<br/>Đội ngũ SeaFood Store</p>
      <br/>
      <p><i>Trương Quốc Duy</i></p>
    `,
  };

  await mailer.sendMail(mailOptions);
};

export async function sendPasswordResetCode({ to, name, code }) {
  const html = `
    <h2>Yêu cầu đặt lại mật khẩu</h2>
    <p>Xin chào ${name || ""},</p>
    <p>Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản tại <strong>SeaFood Store</strong>.</p>
    <p>Mã xác thực (OTP) của bạn là:</p>
    <h3 style="font-size:24px;letter-spacing:4px;">${code}</h3>
    <p>Mã này có hiệu lực trong 10 phút.</p>
    <p>Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email này.</p>
    <br/>
    <p>Trân trọng,<br/>SeaFood Store</p>
  `;

  await mailer.sendMail({
    from: `"SeaFood Store" <${process.env.SMTP_USER}>`,
    to,
    subject: "Mã xác thực đặt lại mật khẩu",
    html,
  });
}
