// The room engine uses fixed SQL and passes values separately. Only those
// statements use this adapter. None of their literals contain question marks.
export function postgresRooms(query) {
  return {
    dialect: "postgres",
    prepare(text) {
      let index = 0;
      const sql = text.replaceAll("?", () => "$" + ++index);
      return {
        bind(...values) {
          if (values.length !== index) throw new Error("Wrong number of room parameters");
          return {
            run: () => query(sql, values),
            async first() {
              const [row] = await query(sql, values);
              if (!row) return null;
              // PostgreSQL returns bigint as text. Milliseconds fit safely
              // into a JS number and must compare as numbers across requests.
              return {
                ...row,
                host_seen: Number(row.host_seen),
                guest_seen: row.guest_seen == null ? null : Number(row.guest_seen),
                expires: Number(row.expires),
              };
            },
          };
        },
      };
    },
  };
}
