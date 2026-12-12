import Link from "next/link";

export function Brand() {
  return <Link className="brand" href="/"><span className="brand-mark" aria-hidden="true">q</span>QuoteFlow</Link>;
}

export function AuthLayout({ title, description, message, children }: {
  title: string; description: string; message?: string; children?: React.ReactNode;
}) {
  return <main className="auth-page">
    <div className="auth-aside">
      <Brand />
      <div className="auth-intro">
        <p className="eyebrow">Distributor sales desk</p>
        <h2>From retailer enquiry to a quote you can send.</h2>
        <p>Check each request against your catalogue, share the approved quote, and see who needs a follow-up.</p>
      </div>
    </div>
    <section className="auth-card">
      <h1>{title}</h1>
      <p>{description}</p>
      {message && <div className="notice" role="status">{message}</div>}
      {children}
    </section>
  </main>;
}
