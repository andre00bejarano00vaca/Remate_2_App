import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Text, TextInput, Button, List, Checkbox } from "react-native-paper";
import { CattleColors } from "../styles/colors";

const DEFAULT_PAGE = 8;

/**
 * Lista de selección múltiple con búsqueda + “ver más”.
 * Equivalente a SearchableRadioList cuando se pueden elegir varias opciones
 * (p. ej. las cabañas de un remate).
 *
 * - `values`: ids seleccionados.
 * - `onChange(ids, items)`: se llama con todos los ids y objetos seleccionados.
 */
export default function SearchableCheckList({
  items = [],
  values = [],
  onChange,
  getId = (item) => item?.id,
  getLabel = (item) => item?.nombre ?? String(item?.id ?? ""),
  searchPlaceholder = "Buscar…",
  emptyText = "Sin opciones",
  pageSize = DEFAULT_PAGE,
}) {
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(pageSize);

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [query, pageSize, items?.length]);

  const list = Array.isArray(items) ? items : [];
  const selectedIds = useMemo(
    () => new Set((Array.isArray(values) ? values : []).map((v) => String(v))),
    [values]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((it) =>
      String(getLabel(it) ?? "")
        .toLowerCase()
        .includes(q)
    );
  }, [list, query, getLabel]);

  // Los seleccionados primero (fácil de ver/quitar)
  const ordered = useMemo(() => {
    const sel = filtered.filter((it) => selectedIds.has(String(getId(it))));
    const rest = filtered.filter((it) => !selectedIds.has(String(getId(it))));
    return [...sel, ...rest];
  }, [filtered, selectedIds, getId]);

  const visible = ordered.slice(0, visibleCount);
  const remaining = Math.max(0, ordered.length - visible.length);

  const toggle = (item) => {
    const id = String(getId(item));
    const nextIds = new Set(selectedIds);
    if (nextIds.has(id)) nextIds.delete(id);
    else nextIds.add(id);
    const nextItems = list.filter((it) => nextIds.has(String(getId(it))));
    onChange?.(nextItems.map((it) => getId(it)), nextItems);
  };

  const selectedLabels = list
    .filter((it) => selectedIds.has(String(getId(it))))
    .map((it) => getLabel(it));

  return (
    <View style={styles.wrap}>
      {selectedLabels.length > 0 ? (
        <Text style={styles.selected}>
          Seleccionadas ({selectedLabels.length}): {selectedLabels.join(", ")}
        </Text>
      ) : (
        <Text style={styles.hint}>Ninguna seleccionada</Text>
      )}

      <TextInput
        label={searchPlaceholder}
        value={query}
        onChangeText={setQuery}
        dense
        style={styles.search}
        autoCapitalize="none"
        right={
          query ? (
            <TextInput.Icon icon="close" onPress={() => setQuery("")} />
          ) : undefined
        }
      />

      {visible.length === 0 ? (
        <List.Item title={list.length === 0 ? emptyText : "Sin coincidencias"} />
      ) : (
        visible.map((item) => {
          const id = getId(item);
          const checked = selectedIds.has(String(id));
          return (
            <List.Item
              key={String(id)}
              title={getLabel(item)}
              onPress={() => toggle(item)}
              right={() => <Checkbox status={checked ? "checked" : "unchecked"} />}
              style={styles.item}
            />
          );
        })
      )}

      <Text style={styles.count}>
        {ordered.length} de {list.length}
        {query.trim() ? " (filtrados)" : ""}
      </Text>

      {remaining > 0 && (
        <Button
          mode="outlined"
          compact
          style={styles.more}
          onPress={() => setVisibleCount((n) => n + pageSize)}
        >
          Ver más ({remaining} restantes)
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 8,
  },
  selected: {
    fontSize: 13,
    fontWeight: "600",
    color: CattleColors.primary,
    marginBottom: 6,
  },
  hint: {
    fontSize: 12,
    color: "#888",
    marginBottom: 6,
  },
  search: {
    backgroundColor: "#fff",
    marginBottom: 4,
  },
  item: {
    paddingVertical: 0,
    marginBottom: 2,
  },
  count: {
    fontSize: 11,
    color: "#888",
    marginTop: 2,
  },
  more: {
    marginTop: 6,
  },
});
