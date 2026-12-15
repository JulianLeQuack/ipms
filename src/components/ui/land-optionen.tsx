type Option = { code: string; name: string; gruppe?: string };

/** Optionen für Land/Amt; mit Gruppe als eigene optgroup (REQ-035, 2). */
export function LandOptionen({ optionen }: { optionen: Option[] }) {
  const gruppen = [...new Set(optionen.map((o) => o.gruppe))];
  const liste = (os: Option[]) =>
    os.map((o) => (
      <option key={o.code} value={o.code}>
        {o.name}
      </option>
    ));
  if (gruppen.length === 1 && gruppen[0] === undefined) return <>{liste(optionen)}</>;
  return (
    <>
      {gruppen.map((g) => (
        <optgroup key={g ?? ""} label={g ?? ""}>
          {liste(optionen.filter((o) => o.gruppe === g))}
        </optgroup>
      ))}
    </>
  );
}
