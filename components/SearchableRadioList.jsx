import React, { useEffect, useMemo, useState } from "react";
import { View, StyleSheet } from "react-native";
import { Text, TextInput, Button, List, RadioButton } from "react-native-paper";
import { CattleColors } from "../styles/colors";

const DEFAULT_PAGE = 8;

/**
 * Lista radio con búsqueda + “ver más”, para no inundar modales
 * cuando hay muchas cabañas / prelances / etc.
 */
export default function SearchableRadioList({
  items = [],
  value,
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

  const selected = useMemo(
    () => list.find((it) => String(getId(it)) === String(value)) || null,
    [list, value, getId]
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

  // El seleccionado primero si está en el filtro (fácil de ver/cambiar)
  const ordered = useMemo(() => {
    if (!selected) return filtered;
    const sid = String(getId(selected));
    const rest = filtered.filter((it) => String(getId(it)) !== sid);
    const selInFilter = filtered.some((it) => String(getId(it)) === sid);
    return selInFilter ? [selected, ...rest] : filtered;
  }, [filtered, selected, getId]);

  const visible = ordered.slice(0, visibleCount);
  const remaining = Math.max(0, ordered.length - visible.length);

  const pick = (item) => {
    onChange?.(getId(item), item);
  };

  return (
    <View style={styles.wrap}>
      {selected ? (
        <Text style={styles.selected}>
          Seleccionado: {getLabel(selected)}
        </Text>
      ) : (
        <Text style={styles.hint}>Ninguno seleccionado</Text>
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

      <RadioButton.Group
        onValueChange={(v) => {
          const item = list.find((it) => String(getId(it)) === String(v));
          if (item) pick(item);
          else onChange?.(v, null);
        }}
        value={value ?? null}
      >
        {visible.length === 0 ? (
          <List.Item title={list.length === 0 ? emptyText : "Sin coincidencias"} />
        ) : (
          visible.map((item) => {
            const id = getId(item);
            return (
              <List.Item
                key={String(id)}
                title={getLabel(item)}
                onPress={() => pick(item)}
                right={() => <RadioButton value={id} />}
                style={styles.item}
              />
            );
          })
        )}
      </RadioButton.Group>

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
