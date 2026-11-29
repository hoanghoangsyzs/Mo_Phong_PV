import "./LandingPage.css";

type Props = { onStart: (mode: "login" | "register") => void };

export function LandingPage({ onStart }: Props) {
  return (
    <div className="landing">
      <header className="landing-nav">
        <a className="landing-brand" href="#top" aria-label="InterviewAI - trang chủ"><span className="landing-brand-mark">i<span>.</span></span> interview<span>AI</span></a>
        <nav aria-label="Điều hướng trang chủ"><a href="#cach-hoat-dong">Cách hoạt động</a><a href="#tinh-nang">Tính năng</a></nav>
        <div className="landing-nav-actions"><button className="landing-login" onClick={() => onStart("login")}>Đăng nhập</button><button className="landing-button landing-button-small" onClick={() => onStart("register")}>Bắt đầu <span>↗</span></button></div>
      </header>
      <main id="top">
        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="landing-kicker"><span /> KHÔNG GIAN LUYỆN PHỎNG VẤN CỦA BẠN</p>
            <h1>Chuẩn bị tốt hơn.<br /><em>Tự tin</em> trả lời.</h1>
            <p className="landing-intro">Từ CV và vị trí ứng tuyển đến một buổi phỏng vấn mô phỏng. Luyện tập, nhận phản hồi và tiến bộ theo cách của bạn.</p>
            <div className="landing-hero-actions"><button className="landing-button" onClick={() => onStart("register")}>Bắt đầu luyện tập <span>↗</span></button><a className="landing-link" href="#cach-hoat-dong">Khám phá cách hoạt động <span>↓</span></a></div>
            <div className="landing-hero-note"><span>✳</span><p>Mỗi lần luyện tập là một bước<br />gần hơn đến buổi phỏng vấn thật.</p></div>
          </div>
          <div className="landing-visual" aria-label="Minh họa một phiên luyện phỏng vấn">
            <div className="landing-visual-top"><span>INTERVIEWAI / PHIÊN LUYỆN TẬP</span><span>● ● ●</span></div>
            <div className="landing-question"><div className="landing-question-label"><span>✳</span> CÂU HỎI PHỎNG VẤN</div><p>Hãy kể về một dự án mà bạn tự hào nhất.</p><div className="landing-question-meta"><span>Câu hỏi ví dụ</span><span>↗</span></div></div>
            <div className="landing-answer"><div className="landing-avatar">B</div><div><strong>Câu trả lời của bạn</strong><p>Bắt đầu bằng bối cảnh, việc bạn đã làm và kết quả đạt được.</p></div><span className="landing-mic">◉</span></div>
            <div className="landing-feedback"><div><span className="landing-feedback-icon">✳</span><strong>Phản hồi sau câu trả lời</strong></div><p>Nhìn lại cách diễn đạt và những điểm có thể cải thiện.</p><div className="landing-progress"><i /><i /><i /><i /><i /><i /><i /><i /></div></div>
            <span className="landing-visual-caption">LUYỆN TẬP THEO CÁCH CỦA BẠN</span>
          </div>
        </section>
        <section className="landing-strip" aria-label="Các hình thức luyện tập"><span>PHỎNG VẤN MÔ PHỎNG</span><i>✳</i><span>GIỌNG NÓI & VĂN BẢN</span><i>✳</i><span>PHẢN HỒI SAU MỖI CÂU</span><i>✳</i><span>THEO DÕI TIẾN BỘ</span></section>
        <section className="landing-section landing-how" id="cach-hoat-dong"><div className="landing-section-heading"><p className="landing-kicker">CÁCH HOẠT ĐỘNG</p><h2>Một buổi luyện tập.<br /><em>Nhiều điều để tiến bộ.</em></h2><p>Chuẩn bị cho cuộc trò chuyện tiếp theo bằng những bước đơn giản.</p></div>
          <div className="landing-steps"><article><span className="landing-step-index">01 / CHUẨN BỊ</span><div className="landing-step-symbol">↗</div><h3>Chọn hướng đi</h3><p>Chọn vị trí, trình độ và thêm mô tả công việc hoặc thông tin CV đã duyệt để cá nhân hóa phiên luyện tập.</p></article><article><span className="landing-step-index">02 / THỰC HÀNH</span><div className="landing-step-symbol">✳</div><h3>Trả lời theo cách của bạn</h3><p>Luyện trả lời từng câu hỏi bằng giọng nói hoặc văn bản, với thời gian và không gian dành riêng cho bạn.</p></article><article><span className="landing-step-index">03 / NHÌN LẠI</span><div className="landing-step-symbol">↗</div><h3>Hiểu điều cần cải thiện</h3><p>Xem phản hồi, báo cáo tổng kết và các bài luyện được gợi ý từ câu trả lời của bạn.</p></article></div>
        </section>
        <section className="landing-section landing-features" id="tinh-nang"><div><p className="landing-kicker">DÀNH CHO HÀNH TRÌNH CỦA BẠN</p><h2>Luyện tập có<br /><em>định hướng.</em></h2><p className="landing-feature-intro">Một nơi để chuẩn bị câu chuyện của bạn và theo dõi sự tiến bộ qua từng lần luyện.</p><button className="landing-button landing-button-light" onClick={() => onStart("register")}>Tạo tài khoản <span>↗</span></button></div><div className="landing-feature-list"><article><span>01</span><div><h3>CV và công việc bạn hướng tới</h3><p>Duyệt thông tin từ CV và kết hợp mô tả công việc để tạo bối cảnh cho phiên phỏng vấn.</p></div><b>↗</b></article><article><span>02</span><div><h3>Phản hồi để luyện tiếp</h3><p>Xem điểm theo tiêu chí và nhận gợi ý cải thiện câu trả lời sau mỗi phiên.</p></div><b>↗</b></article><article><span>03</span><div><h3>Theo dõi quá trình của bạn</h3><p>Lưu lịch sử phỏng vấn, thực hành bài luyện và xem lại tiến bộ.</p></div><b>↗</b></article></div></section>
        <section className="landing-cta"><p className="landing-kicker">SẴN SÀNG KHI BẠN SẴN SÀNG</p><h2>Buổi phỏng vấn tốt hơn<br /><em>bắt đầu từ đây.</em></h2><button className="landing-button" onClick={() => onStart("register")}>Bắt đầu luyện tập <span>↗</span></button></section>
      </main>
      <footer className="landing-footer"><a className="landing-brand" href="#top"><span className="landing-brand-mark">i<span>.</span></span> interview<span>AI</span></a><p>Nơi chuẩn bị cho những cuộc trò chuyện quan trọng.</p><a href="#top">Về đầu trang ↑</a></footer>
    </div>
  );
}
