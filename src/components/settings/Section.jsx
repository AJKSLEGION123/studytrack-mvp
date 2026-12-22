export function Section({ id, title, text, children }) {
  return (
    <section id={id} className="settings-section">
      <div>
        <h2>{title}</h2>
        {text && <p className="muted">{text}</p>}
      </div>
      <div className="settings-body">{children}</div>
    </section>
  );
}
