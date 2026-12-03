export default function HomePage() {
  return (
    <main
      style={{
        padding: "24px 32px",
        borderRadius: "12px",
        border: "1px solid #1e293b",
        backgroundColor: "#11161f",
        boxShadow: "0 10px 30px rgba(0, 0, 0, 0.35)",
        display: "flex",
        alignItems: "center",
        gap: "12px",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: "10px",
          height: "10px",
          borderRadius: "9999px",
          backgroundColor: "#22c55e",
          boxShadow: "0 0 10px rgba(34, 197, 94, 0.7)",
          flexShrink: 0,
        }}
      />
      <h1
        style={{
          margin: 0,
          fontSize: "1.125rem",
          fontWeight: 600,
          letterSpacing: "-0.01em",
        }}
      >
        Battle Blueprint Studio License Server — Online
      </h1>
    </main>
  );
}
