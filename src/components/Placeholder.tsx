export default function Placeholder({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-6 rounded-2xl border border-line bg-card p-6 text-muted">{text}</p>
    </div>
  )
}
