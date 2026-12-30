import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  ScrollView,
  StyleSheet,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from "react-native";
import {
  TextInput,
  Button,
  Title,
  Text,
  Card,
  IconButton,
  Chip,
  Portal,
  Modal,
  Searchbar,
  Snackbar,
  Checkbox,
} from "react-native-paper";
import { CattleColors } from "../styles/colors";
import { List, RadioButton, Switch, DateTimePicker } from "react-native-paper";
import AuctionModal from "../components/AuctionModal";
import SearchableRadioList from "../components/SearchableRadioList";

import { getUsersPaginado, createteUser, getCabaneros, getJefesCorrales, getRoles, updateUser, deleteUser } from "../services/userService";
import {
  getAuctions,
  getAuctionsPaginado,
  getAuctionById,
  createAuction,
  updateAuction,
  updateAuctionRegla,
  deleteAuction,
  reabrirAuction,
  publicarAuction,
} from "../services/auctionService";
import { getLots, getLotsPaginado, createLot, updateLot, deleteLot } from "../services/lotService";
import { getBids, getBidsPaginado, createBid, updateBid, deleteBid } from "../services/bidService";

import { getCabanas, getCabanasPaginado, createCabana, updateCabana, deleteCabana } from "../services/cabanaService";
import PDFGenerator from "../components/PDFGenerator";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { authFetch, endSession } from "../services/authSession";
import ReporteScreen from "../components/Reporte";
import apiClient from "../api/apiClient";
import { apiBaseUrl } from "../config/env";
import BidCorrectionModal from "../components/BidCorrectionModal"
import finalizarLote from "../services/finalizarLote";
import { DatePickerModal } from 'react-native-paper-dates';
import LoteExtraInfo from "../components/LoteExtraInfo";
import RematesScreen from "../components/RematesScreen";
import AppHeader from "../components/AppHeader";
import SideMenu from "../components/SideMenu";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { File } from "expo-file-system";
import { generarContratoParaLote } from "../services/contratoService";
import RemateEnVivoAdminCard from "../modules/remateEnVivo/components/RemateEnVivoAdminCard";
import { isModoEnVivo } from "../modules/remateEnVivo/services/remateEnVivoApi";
import RemateStageStepper, {
  hintForRemateStage,
} from "../components/RemateStageStepper";
import {
  isJefeRolName,
  isAdminCabanaRolName,
  isCabaneroRolName,
  isPersonalCabanaRolName,
  isStaffRolId,
  normalizeRolName,
  rolePriority,
} from "../utils/roles";
import { MODOS_VENTA, normalizeModoVenta } from "../utils/modoVenta";
import { alertDialog, confirmDialog } from "../utils/dialog";

const TAB_SCROLL_EXTRA_BOTTOM = 32;

const isRemateFinalizado = (estado) =>
  String(estado ?? "")
    .trim()
    .toLowerCase() === "finalizado";

const isRemateEnPreparacion = (estado) =>
  String(estado ?? "")
    .trim()
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase() === "preparacion";

/**
 * Cabañas que participan en un remate: la principal (`cabana`) más las de `cabanas`.
 * Un remate sin cabañas devuelve [] (no restringe la elección en los lotes).
 */
const cabanasDeRemate = (remate) => {
  const porId = new Map();
  if (remate?.cabana?.id != null) porId.set(remate.cabana.id, remate.cabana);
  (remate?.cabanas ?? []).forEach((c) => {
    if (c?.id != null) porId.set(c.id, c);
  });
  return [...porId.values()];
};

/** Mensaje del servidor (`{ error }`) si lo hay; si no, el genérico. */
const mensajeDeError = (error, porDefecto) =>
  error?.response?.data?.error || porDefecto;

const isLoteFinalizado = (lote) =>
  String(lote?.estado ?? "")
    .trim()
    .toUpperCase() === "FINALIZADO";

const etiquetaLote = (lote, id = lote?.id) => {
  const num = String(lote?.numLote ?? "").trim();
  if (num) return `Nº ${num}`;
  if (lote?.nombre) return lote.nombre;
  return `lote #${id ?? ""}`;
};

const remateEstaCerrado = (remate) => {
  if (!remate) return false;
  if (remate.visible === false || remate.archivado) return true;
  const estado = String(remate.estado ?? "")
    .trim()
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase();
  return estado === "finalizado" || estado === "archivado";
};

const remateDelLoteCerrado = (lote, rematesPorId) => {
  const id = lote?.remate?.id ?? lote?.remateId;
  const desdeLista =
    id != null && rematesPorId
      ? rematesPorId.get(id) ?? rematesPorId.get(Number(id))
      : undefined;
  return remateEstaCerrado(desdeLista) || remateEstaCerrado(lote?.remate);
};

/**
 * Staff puede marcar cualquier lote visible: el servidor no le aplica el resguardo de pujas ni cierre.
 * El jefe solo los abiertos, de remate abierto y sin pujas: esos son los que el DELETE acepta.
 * El personal de cabaña no elimina lotes.
 */
const loteSePuedeMarcarParaEliminar = (
  lote,
  isAdmin,
  isJefe,
  rematesPorId,
  lotesConPujas,
  pujasListas
) => {
  if (isAdmin) return true;
  if (!isJefe) return false;
  if (isLoteFinalizado(lote)) return false;
  if (remateDelLoteCerrado(lote, rematesPorId)) return false;
  if (!pujasListas) return false;
  if (lotesConPujas?.has(String(lote?.id))) return false;
  return true;
};

const loteCoincideBusqueda = (lote, query) =>
  (lote?.nombre || "").toLowerCase().includes(String(query || "").toLowerCase());

const etiquetaPuja = (puja) => {
  const lote = puja?.lote?.numLote ?? puja?.lote?.id;
  return lote != null && String(lote).trim() !== ""
    ? `puja #${puja?.id} (lote ${lote})`
    : `puja #${puja?.id}`;
};

const pujaCoincideBusqueda = (puja, query) =>
  `${puja?.monto ?? ""}`.includes(String(query || ""));

export default function AdminPanelScreen({ navigation }) {

  const PAGE_SIZE = 20;
  const insets = useSafeAreaInsets();
  const tabScrollContentStyle = {
    paddingTop: 10,
    paddingBottom: Math.max(insets.bottom, 0) + TAB_SCROLL_EXTRA_BOTTOM,
  };

  const [refreshing, setRefreshing] = useState(false);

  const [activeTab, setActiveTab] = useState('remates');
  const [loading, setLoading] = useState(false);
  const [modalSaving, setModalSaving] = useState(false);
  const [savingCard, setSavingCard] = useState(null); // { type, id }
  const [successCard, setSuccessCard] = useState(null);
  const [snackbar, setSnackbar] = useState({ visible: false, message: "" });
  const successTimerRef = useRef(null);
  const [currentRolId, setCurrentRolId] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isJefe, setIsJefe] = useState(false);
  const [isAdminCabana, setIsAdminCabana] = useState(false);
  const [isPersonalCabana, setIsPersonalCabana] = useState(false);
  const [rolName, setRolName] = useState(null);
  const [roleOptions, setRoleOptions] = useState([
    { id: 1, name: "CLIENTE" },
    { id: 2, name: "ADMIN" },
    { id: 3, name: "COLABORADOR" },
    { id: 4, name: "SUPER_USUARIO" },
    { id: 5, name: "CABAÑERO" },
  ]);
  const [jefesCorrales, setJefesCorrales] = useState([]);

  const showToast = useCallback((message) => {
    setSnackbar({ visible: true, message });
  }, []);

  const clearCardFeedback = useCallback(() => {
    setSavingCard(null);
    setSuccessCard(null);
    if (successTimerRef.current) {
      clearTimeout(successTimerRef.current);
      successTimerRef.current = null;
    }
  }, []);

  const flashSuccessCard = useCallback((type, id) => {
    setSavingCard(null);
    if (id == null) return;
    setSuccessCard({ type, id });
    if (successTimerRef.current) clearTimeout(successTimerRef.current);
    successTimerRef.current = setTimeout(() => {
      setSuccessCard(null);
      successTimerRef.current = null;
    }, 2200);
  }, []);

  const getCardStyle = useCallback(
    (baseStyle, type, id) => {
      const next = [baseStyle];
      if (savingCard?.type === type && savingCard?.id === id) next.push(styles.cardSaving);
      if (successCard?.type === type && successCard?.id === id) next.push(styles.cardSuccess);
      return next;
    },
    [savingCard, successCard]
  );

  useEffect(() => {
    return () => {
      if (successTimerRef.current) clearTimeout(successTimerRef.current);
    };
  }, []);

  const currentPriority = rolePriority(
    roleOptions.find((r) => Number(r.id) === Number(currentRolId)) || { name: rolName }
  );
  const editableRoleOptions = roleOptions
    .filter((r) => normalizeRolName(r.name) !== "SUPER_USUARIO")
    .filter((r) => currentPriority > rolePriority(r));

  const buildUserPayload = (user, includePassword = false) => {
    const rolId = typeof user?.rol === "object" && user?.rol !== null
      ? user.rol.id
      : (user?.rol ?? user?.rolId);

    const toLong = (value) => {
      if (value === "" || value === undefined || value === null) return null;
      const n = Number(value);
      return Number.isNaN(n) ? null : n;
    };

    const payload = {
      username: user?.username,
      nombre: user?.nombre,
      celular: toLong(user?.celular),
      ci: toLong(user?.ci),
      aprobado: Boolean(user?.aprobado),
      visible: user?.visible !== false,
      rol: rolId != null ? Number(rolId) : null,
    };

    if (includePassword && user?.password) {
      payload.password = user.password;
    }

    Object.keys(payload).forEach((key) => {
      if (payload[key] === undefined || payload[key] === null) delete payload[key];
    });

    return payload;
  };

  // Usuarios
  const [users, setUsers] = useState([]);
  const [userPage, setUserPage] = useState(0);
  const [userTotalPages, setUserTotalPages] = useState(0);
  const [userTotalElements, setUserTotalElements] = useState(0);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [showUserModal, setShowUserModal] = useState(false);

  const [editingUser, setEditingUser] = useState(null);
  const reportes = {
    remate: "Prelance Primavera 2025",
    fecha: "30/10/2025",
    lugar: "Centro Ganadero Santa Cruz",
    lote: {
      numero: 12,
      tipo: "Toros Brahman",
      cantidad: 8,
      pesoPromedio: 450,
    },
    prelances: [
      { postor: "Ganadera El Sol", monto: 4500 },
      { postor: "Estancia La Palma", monto: 4700 },
      { postor: "Agropecuaria San José", monto: 5000 },
    ],
    ganador: "Agropecuaria San José",
    precioFinal: 5000,
  };

  // Remates
  const [auctions, setAuctions] = useState([]);
  const [auctionPage, setAuctionPage] = useState(0);
  const [auctionTotalPages, setAuctionTotalPages] = useState(0);
  const [auctionTotalElements, setAuctionTotalElements] = useState(0);
  const [auctionSearchQuery, setAuctionSearchQuery] = useState('');
  const [showAuctionModal, setShowAuctionModal] = useState(false);
  const [editingAuction, setEditingAuction] = useState(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);


  // Lotes
  const [cattleLots, setCattleLots] = useState([]);
  const [lotPage, setLotPage] = useState(0);
  const [lotTotalPages, setLotTotalPages] = useState(0);
  const [lotTotalElements, setLotTotalElements] = useState(0);
  const [lotSearchQuery, setLotSearchQuery] = useState('');
  /** 'all' | remateId — filtro de lotes por prelance/remate */
  const [lotRemateFilter, setLotRemateFilter] = useState('all');
  const [rematesForLotFilter, setRematesForLotFilter] = useState([]);
  const [showLotModal, setShowLotModal] = useState(false);
  const [editingLot, setEditingLot] = useState(null);
  const [selectedLotIds, setSelectedLotIds] = useState([]);
  const [deletingSelectedLots, setDeletingSelectedLots] = useState(false);
  const [lotesListaCompleta, setLotesListaCompleta] = useState([]);
  const [listaCompletaLista, setListaCompletaLista] = useState(false);
  const [listaCompletaCargando, setListaCompletaCargando] = useState(false);
  const [listaCompletaError, setListaCompletaError] = useState(false);
  const [lotesConPujas, setLotesConPujas] = useState(() => new Set());
  const [pujasListas, setPujasListas] = useState(false);
  const [pujasCargando, setPujasCargando] = useState(false);
  const [pujasErrorEliminar, setPujasErrorEliminar] = useState(false);

  //cabanas
  const [cabanas, setCabanas] = useState([]);
  const [cabanasForSelect, setCabanasForSelect] = useState([]);
  // Usuarios con rol CABAÑERO: candidatos a responsable de una cabaña
  const [cabaneros, setCabaneros] = useState([]);
  // jefesCorrales se declara arriba con el resto de auth
  // Un lote solo admite cabañas del remate elegido (el servidor también lo exige).
  const cabanasParaLote = (() => {
    const remate = rematesForLotFilter.find(
      (r) => String(r.id) === String(editingLot?.remate?.id)
    );
    const permitidas = cabanasDeRemate(remate);
    if (permitidas.length === 0) return cabanasForSelect;
    const ids = new Set(permitidas.map((c) => c.id));
    return cabanasForSelect.filter((c) => ids.has(c.id));
  })();
  const [cabanaPage, setCabanaPage] = useState(0);
  const [cabanaTotalPages, setCabanaTotalPages] = useState(0);
  const [cabanaTotalElements, setCabanaTotalElements] = useState(0);
  const [cabanaSearchQuery, setCabanaSearchQuery] = useState('');
  const [showCabanaModal, setShowCabanaModal] = useState(false);
  const [editingCabana, setEditingCabana] = useState(null);


  // Pujas
  const [bids, setBids] = useState([]);
  const [bidPage, setBidPage] = useState(0);
  const [bidTotalPages, setBidTotalPages] = useState(0);
  const [bidTotalElements, setBidTotalElements] = useState(0);
  const [bidSearchQuery, setBidSearchQuery] = useState('');
  const [correctionVisible, setCorrectionVisible] = useState(false);
  const [selectedBid, setSelectedBid] = useState(null);
  const [newBidValue, setNewBidValue] = useState("");
  const [selectedBidIds, setSelectedBidIds] = useState([]);
  const [deletingSelectedBids, setDeletingSelectedBids] = useState(false);
  const [bidsListaCompleta, setBidsListaCompleta] = useState([]);
  const [bidsListaCompletaLista, setBidsListaCompletaLista] = useState(false);
  const [bidsListaCompletaCargando, setBidsListaCompletaCargando] = useState(false);
  const [bidsListaCompletaError, setBidsListaCompletaError] = useState(false);
  const [loteId, setLoteId] = useState()

  // Reportes
  const [reports, setReports] = useState({});

  // Cargar datos de ejemplo
  useEffect(() => {
    loadAuctions(0);
  }, []);
  useEffect(() => {
    const loadCurrentRole = async () => {
      try {
        const stored = await AsyncStorage.getItem("rol");
        const storedName = await AsyncStorage.getItem("rolName");
        setRolName(storedName);
        if (!stored) {
          setCurrentRolId(null);
        setIsAdmin(false);
        setIsJefe(false);
        setIsAdminCabana(false);
        setIsPersonalCabana(false);
        return;
      }
      const asNumber = parseInt(stored, 10);
      if (Number.isNaN(asNumber)) {
        setCurrentRolId(null);
        setIsAdmin(false);
        setIsJefe(false);
        setIsAdminCabana(false);
        setIsPersonalCabana(false);
        return;
      }
      setCurrentRolId(asNumber);
      const staff = isStaffRolId(asNumber);
      const jefe = isJefeRolName(storedName);
      const adminCabana = isAdminCabanaRolName(storedName) || isCabaneroRolName(storedName);
      const personalCabana = isPersonalCabanaRolName(storedName);
      setIsAdmin(staff);
      setIsJefe(jefe && !staff);
      setIsAdminCabana(adminCabana && !staff);
      setIsPersonalCabana(personalCabana && !staff);
      if ((jefe || personalCabana) && !staff) {
        setActiveTab("lotes");
      }
      } catch (error) {
        console.error("Error leyendo rol actual:", error);
        setCurrentRolId(null);
        setIsAdmin(false);
        setIsJefe(false);
        setIsAdminCabana(false);
        setIsPersonalCabana(false);
      }
    };
    loadCurrentRole();
  }, []);

  useEffect(() => {
    getRoles()
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setRoleOptions(
            list.map((r) => ({ id: r.id, name: r.name || String(r.id) }))
          );
        }
      })
      .catch(() => {});
    getJefesCorrales()
      .then((list) => setJefesCorrales(Array.isArray(list) ? list : []))
      .catch(() => setJefesCorrales([]));
  }, []);

  useEffect(() => {
    const loadLoteId = async () => {
      try {
        const id = await AsyncStorage.getItem("Lote");
        setLoteId(id);
      } catch (_) {
        /* ignore */
      }
    };
    loadLoteId();
  }, []);

  useEffect(() => {
    if (activeTab === "usuarios") loadUser(userPage);
    else if (activeTab === "remates") loadAuctions(auctionPage);
    else if (activeTab === "lotes") {
      loadRematesForLotFilter();
      loadLots(lotPage, lotRemateFilter);
      loadListaCompletaLotes();
      loadPujasParaEliminar();
    }
    else if (activeTab === "cabanas") loadCabanas(cabanaPage);
    else if (activeTab === "pujas") {
      loadPujas(bidPage);
      loadListaCompletaPujas();
    }
  }, [activeTab, isPersonalCabana, isAdminCabana, isAdmin, isJefe]);

  // Cabañas para selects de remate/lote (lista completa, no depende del tab)
  useEffect(() => {
    if (showAuctionModal || showLotModal) {
      loadCabanasForSelect();
    }
  }, [showAuctionModal, showLotModal]);

  // Cabañeros para elegir al responsable al crear/editar una cabaña
  useEffect(() => {
    if (!showCabanaModal) return;
    getCabaneros()
      .then((data) => setCabaneros(Array.isArray(data) ? data : []))
      .catch((error) => {
        console.error("Error cargando cabañeros:", error);
        setCabaneros([]);
      });
  }, [showCabanaModal]);

  const applyPage = (data, setters) => {
    const content = data?.content ?? [];
    setters.setItems(content);
    setters.setPage(data?.page ?? 0);
    setters.setTotalPages(data?.totalPages ?? 0);
    setters.setTotalElements(data?.totalElements ?? 0);
    return content;
  };

  const loadUser = async (pageToLoad = userPage) => {
    try {
      const data = await getUsersPaginado({ page: pageToLoad, size: PAGE_SIZE });
      applyPage(data, {
        setItems: setUsers,
        setPage: setUserPage,
        setTotalPages: setUserTotalPages,
        setTotalElements: setUserTotalElements,
      });
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "No se pudieron cargar los usuarios");
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      if (activeTab === "usuarios") await loadUser(userPage);
      else if (activeTab === "remates") await loadAuctions(auctionPage);
      else if (activeTab === "lotes") {
        await loadLots(lotPage);
        await loadListaCompletaLotes();
        await loadPujasParaEliminar();
      }
      else if (activeTab === "cabanas") await loadCabanas(cabanaPage);
      else if (activeTab === "pujas") {
        await loadPujas(bidPage);
        await loadListaCompletaPujas();
      }
      else await loadAuctions(0);
    } catch (e) {
      console.error(e);
    } finally {
      setRefreshing(false);
    }
  };

  // Funciones de acción
  const handleUserAction = async (userId, action, data = null, newRole = null, rolId) => {
    if (userId != null) setSavingCard({ type: "usuario", id: userId });
    setLoading(true);
    try {
      if (action === "approve") {
        await updateUser(userId, { aprobado: true });
      } else if (action === "reject") {
        await updateUser(userId, { aprobado: false });
      } else if (action === "changeRole") {
        await updateUser(userId, { rol: rolId });
      } else if (action === "delete") {
        await updateUser(userId, { ...data, visible: false });
      } else if (action === "update") {
        const payload = buildUserPayload(data, Boolean(data?.password));
        await updateUser(userId, payload);
      } else if (action === "create") {
        const payload = buildUserPayload(data, true);
        await createteUser(payload);
      }
      await loadUser(userPage);
      if (action === "create") {
        clearCardFeedback();
        showToast("Usuario creado");
      } else if (action === "approve") {
        flashSuccessCard("usuario", userId);
        showToast("Usuario aprobado");
      } else if (action === "reject") {
        flashSuccessCard("usuario", userId);
        showToast("Usuario rechazado");
      } else if (action === "delete" || data?.visible === false) {
        clearCardFeedback();
        showToast("Usuario eliminado");
      } else {
        flashSuccessCard("usuario", userId);
        showToast("Usuario actualizado");
      }
    } catch (error) {
      clearCardFeedback();
      Alert.alert("Error", "No se pudo realizar la acción" + error.message);
      console.error(error);
      throw error;
    } finally {
      setLoading(false);
    }
  };


  const handleAuctionAction = async (auctionId, action, data = null) => {
    if (auctionId != null) setSavingCard({ type: "remate", id: auctionId });
    setLoading(true);
    try {
      let saved = null;
      if (action === "create") {
        saved = await createAuction(data);
      } else if (action === "update") {
        saved = await updateAuction(auctionId, data);
      } else if (action === "delete") {
        await deleteAuction(auctionId);
      }
      await loadAuctions(auctionPage);
      const softDelete = action === "update" && data?.visible === false;
      if (action === "delete" || softDelete) {
        clearCardFeedback();
        showToast("Prelance eliminado");
      } else if (action === "create") {
        flashSuccessCard("remate", saved?.id);
        showToast("Prelance creado");
      } else {
        flashSuccessCard("remate", auctionId);
        showToast("Prelance actualizado");
      }
      return saved;
    } catch (error) {
      clearCardFeedback();
      console.error(error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const handleLotAction = async (lotId, action, data = null) => {
    if (lotId != null) setSavingCard({ type: "lote", id: lotId });
    setLoading(true);
    try {
      let saved = null;
      if (action === "create") {
        saved = await createLot(data);
      } else if (action === "update") {
        saved = await updateLot(lotId, data);
      } else if (action === "delete") {
        await deleteLot(lotId);
      }
      await loadLots(lotPage);
      await loadListaCompletaLotes();
      await loadPujasParaEliminar();
      const softDelete = action === "update" && data?.visible === false;
      if (action === "delete" || softDelete) {
        clearCardFeedback();
        setSelectedLotIds((prev) => prev.filter((id) => String(id) !== String(lotId)));
        showToast("Lote eliminado");
      } else if (action === "create") {
        flashSuccessCard("lote", saved?.id);
        showToast("Lote creado");
      } else {
        flashSuccessCard("lote", lotId);
        showToast("Lote actualizado");
      }
      return saved;
    } catch (error) {
      clearCardFeedback();
      alertDialog("Error", mensajeDeError(error, "No se pudo procesar el lote"));
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSelectedLots = async (ids) => {
    const lotesPorId = new Map();
    for (const lote of lotesListaCompleta) lotesPorId.set(String(lote.id), lote);
    for (const lote of cattleLots) lotesPorId.set(String(lote.id), lote);
    const lotesABorrar = (Array.isArray(ids) ? ids : [])
      .map((id) => lotesPorId.get(String(id)))
      .filter(Boolean);
    if (lotesABorrar.length === 0 || deletingSelectedLots) return;

    const cantidad = lotesABorrar.length;
    const ok = await confirmDialog(
      "Eliminar lotes",
      isJefe
        ? `¿Eliminar ${cantidad} lote${cantidad === 1 ? "" : "s"}? Dejarán de verse. No se pueden eliminar los que ya tienen pujas o están cerrados.`
        : `¿Eliminar ${cantidad} lote${cantidad === 1 ? "" : "s"}? Dejarán de verse.`
    );
    if (!ok) return;

    setDeletingSelectedLots(true);
    setLoading(true);
    const fallidos = [];
    const eliminados = [];
    try {
      for (const lote of lotesABorrar) {
        try {
          if (isJefe) {
            await deleteLot(lote.id);
          } else {
            await updateLot(lote.id, { ...lote, visible: false });
          }
          eliminados.push(lote.id);
        } catch (error) {
          fallidos.push({
            id: lote.id,
            nombre: etiquetaLote(lote),
            mensaje: mensajeDeError(error, error?.message || "No se pudo eliminar"),
          });
        }
      }
      await loadLots(lotPage);
      await loadListaCompletaLotes();
      await loadPujasParaEliminar();
      setSelectedLotIds(fallidos.map((f) => f.id));
      if (fallidos.length === 0) {
        showToast(
          eliminados.length === 1
            ? "Lote eliminado"
            : `Se eliminaron ${eliminados.length} lotes`
        );
        return;
      }
      const detalle = fallidos
        .map((f) => `${f.nombre}: ${f.mensaje}`)
        .join("\n");
      const hechos =
        eliminados.length === 0
          ? "No se eliminó ningún lote."
          : `Se eliminaron ${eliminados.length} lote${eliminados.length === 1 ? "" : "s"}.`;
      alertDialog("Eliminar lotes", `${hechos}\n\nNo se pudieron eliminar:\n${detalle}`);
    } finally {
      setDeletingSelectedLots(false);
      setLoading(false);
    }
  };

  const loadAuctions = async (pageToLoad = auctionPage) => {
    try {
      const data = await getAuctionsPaginado({
        page: pageToLoad,
        size: PAGE_SIZE,
        alcance: isPersonalCabana || isAdminCabana ? "propia" : undefined,
      });
      const content = applyPage(data, {
        setItems: setAuctions,
        setPage: setAuctionPage,
        setTotalPages: setAuctionTotalPages,
        setTotalElements: setAuctionTotalElements,
      });
      setReports((prev) => ({
        ...prev,
        totalAuctions: data?.totalElements ?? content.length,
      }));
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "No se pudieron cargar los prelances");
    }
  };

  const handleFinalizarRemate = (remate) => {
    if (!remate?.id) return;

    if (isRemateFinalizado(remate.estado)) {
      Alert.alert("Prelance finalizado", "Este prelance ya está marcado como finalizado.");
      return;
    }

    Alert.alert(
      "Finalizar prelance",
      `¿Finalizar "${remate.nombre}"? Se notificará a los usuarios conectados y no podrán seguir pujando en vivo.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Finalizar",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              await finalizarLote(remate.id);
              await loadAuctions(auctionPage);
              Alert.alert("Listo", "Prelance finalizado correctamente.");
            } catch (error) {
              console.error(error);
              const data = error?.response?.data;
              const ampliado = error?.response?.status === 409 && data?.ampliado;
              if (ampliado) {
                await loadAuctions(auctionPage);
                Alert.alert(
                  "Remate ampliado",
                  data?.error ||
                    "No se cerró el remate: hubo una puja en los últimos 2 minutos. Se actualizó la hora de fin."
                );
              } else {
                Alert.alert("Error", "No se pudo finalizar el prelance.");
              }
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const loadRematesForLotFilter = async () => {
    try {
      const data = await getAuctions(undefined, {
        alcance: isPersonalCabana || isAdminCabana ? "propia" : undefined,
      });
      const list = Array.isArray(data) ? data : data?.content ?? [];
      setRematesForLotFilter(list.filter((r) => r.visible !== false));
    } catch (error) {
      console.error("Error cargando remates para filtro de lotes:", error);
    }
  };

  const loadListaCompletaLotes = async () => {
    if (!(isAdmin || isJefe)) {
      setLotesListaCompleta([]);
      setListaCompletaLista(false);
      setListaCompletaError(false);
      setListaCompletaCargando(false);
      return;
    }
    setListaCompletaCargando(true);
    try {
      const data = await getLots({
        alcance: isPersonalCabana || isAdminCabana ? "propia" : undefined,
      });
      const list = Array.isArray(data) ? data : data?.content ?? [];
      setLotesListaCompleta(list.filter((l) => l.visible !== false));
      setListaCompletaLista(true);
      setListaCompletaError(false);
    } catch (error) {
      console.error("Error cargando la lista completa de lotes:", error);
      setListaCompletaLista(false);
      setListaCompletaError(true);
    } finally {
      setListaCompletaCargando(false);
    }
  };

  const loadPujasParaEliminar = async () => {
    if (!isJefe) {
      setLotesConPujas(new Set());
      setPujasListas(true);
      setPujasCargando(false);
      setPujasErrorEliminar(false);
      return;
    }
    setPujasCargando(true);
    setPujasListas(false);
    try {
      const response = await getBids();
      const list = Array.isArray(response?.data) ? response.data : [];
      const ids = new Set();
      for (const puja of list) {
        const loteId = puja?.lote?.id ?? puja?.loteId;
        if (loteId != null) ids.add(String(loteId));
      }
      setLotesConPujas(ids);
      setPujasListas(true);
      setPujasErrorEliminar(false);
    } catch (error) {
      console.error("Error cargando pujas para eliminar lotes:", error);
      setLotesConPujas(new Set());
      setPujasListas(false);
      setPujasErrorEliminar(true);
    } finally {
      setPujasCargando(false);
    }
  };

  const loadLots = async (pageToLoad = lotPage, remateFilter = lotRemateFilter) => {
    try {
      if (remateFilter !== "all") {
        const data = await getLots({
          alcance: isPersonalCabana || isAdminCabana ? "propia" : undefined,
        });
        const list = Array.isArray(data) ? data : data?.content ?? [];
        const filtered = list.filter(
          (l) => String(l.remate?.id ?? l.remateId) === String(remateFilter)
        );
        setCattleLots(filtered);
        setLotPage(0);
        setLotTotalPages(1);
        setLotTotalElements(filtered.length);
        setReports((prev) => ({
          ...prev,
          totalLots: filtered.length,
          totalSales: filtered.reduce((sum, l) => sum + (l.puja || 0), 0),
        }));
        return;
      }

      const data = await getLotsPaginado({
        page: pageToLoad,
        size: PAGE_SIZE,
        alcance: isPersonalCabana || isAdminCabana ? "propia" : undefined,
      });
      const content = applyPage(data, {
        setItems: setCattleLots,
        setPage: setLotPage,
        setTotalPages: setLotTotalPages,
        setTotalElements: setLotTotalElements,
      });
      setReports((prev) => ({
        ...prev,
        totalLots: data?.totalElements ?? content.length,
        totalSales: content.reduce((sum, l) => sum + (l.puja || 0), 0),
      }));
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "No se pudieron cargar los lotes");
    }
  };

  const handleLotRemateFilter = (remateIdOrAll) => {
    setSelectedLotIds([]);
    setLotRemateFilter(remateIdOrAll);
    loadLots(0, remateIdOrAll);
  };

  const loadCabanas = async (pageToLoad = cabanaPage) => {
    try {
      const data = await getCabanasPaginado({ page: pageToLoad, size: PAGE_SIZE });
      applyPage(data, {
        setItems: setCabanas,
        setPage: setCabanaPage,
        setTotalPages: setCabanaTotalPages,
        setTotalElements: setCabanaTotalElements,
      });
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "No se pudieron cargar las cabañas");
    }
  };

  const loadCabanasForSelect = async () => {
    try {
      const data = await getCabanas();
      const list = Array.isArray(data) ? data : data?.content ?? [];
      setCabanasForSelect(list);
    } catch (error) {
      console.error("Error cargando cabañas para select:", error);
      setCabanasForSelect([]);
    }
  };

  const loadListaCompletaPujas = async () => {
    if (!isAdmin) {
      setBidsListaCompleta([]);
      setBidsListaCompletaLista(false);
      setBidsListaCompletaError(false);
      setBidsListaCompletaCargando(false);
      return;
    }
    setBidsListaCompletaCargando(true);
    try {
      const remateId = await AsyncStorage.getItem("remate");
      let list = [];
      if (remateId) {
        const response = await apiClient.get(`/pujas/remate/${remateId}`);
        list = Array.isArray(response.data) ? response.data : [];
      } else {
        const response = await getBids();
        list = Array.isArray(response?.data) ? response.data : [];
      }
      const ordered = [...list].sort((a, b) => (b.id || 0) - (a.id || 0));
      setBidsListaCompleta(ordered);
      setBidsListaCompletaLista(true);
      setBidsListaCompletaError(false);
    } catch (error) {
      console.error("Error cargando la lista completa de pujas:", error);
      setBidsListaCompletaLista(false);
      setBidsListaCompletaError(true);
    } finally {
      setBidsListaCompletaCargando(false);
    }
  };

  const loadPujas = async (pageToLoad = bidPage) => {
    try {
      const remateId = await AsyncStorage.getItem("remate");
      if (remateId) {
        const response = await apiClient.get(`/pujas/remate/${remateId}`);
        const list = Array.isArray(response.data) ? response.data : [];
        const ordered = [...list].sort((a, b) => (b.id || 0) - (a.id || 0));
        const totalPages = ordered.length === 0 ? 0 : Math.ceil(ordered.length / PAGE_SIZE);
        const safePage =
          totalPages > 0 ? Math.min(Math.max(pageToLoad, 0), totalPages - 1) : 0;
        const start = safePage * PAGE_SIZE;
        setBids(ordered.slice(start, start + PAGE_SIZE));
        setBidPage(safePage);
        setBidTotalElements(ordered.length);
        setBidTotalPages(totalPages);
        return;
      }

      const data = await getBidsPaginado({ page: pageToLoad, size: PAGE_SIZE });
      applyPage(data, {
        setItems: setBids,
        setPage: setBidPage,
        setTotalPages: setBidTotalPages,
        setTotalElements: setBidTotalElements,
      });
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "No se pudieron cargar las pujas");
    }
  };

  //cabanas 
  const handleCabanaAction = async (cabanaId, action, data = null) => {
    if (cabanaId != null) setSavingCard({ type: "cabana", id: cabanaId });
    setLoading(true);
    try {
      let saved = null;
      if (action === "create") {
        saved = await createCabana(data);
      } else if (action === "update") {
        saved = await updateCabana(cabanaId, data);
      } else if (action === "delete") {
        await deleteCabana(cabanaId);
      }
      await loadCabanas(cabanaPage);
      await loadCabanasForSelect();
      const softDelete = action === "update" && data?.visible === false;
      if (action === "delete" || softDelete) {
        clearCardFeedback();
        showToast("Cabaña eliminada");
      } else if (action === "create") {
        flashSuccessCard("cabana", saved?.id);
        showToast("Cabaña creada");
      } else {
        flashSuccessCard("cabana", cabanaId);
        showToast("Cabaña actualizada");
      }
      return saved;
    } catch (error) {
      clearCardFeedback();
      Alert.alert("Error", mensajeDeError(error, "No se pudo procesar la cabaña"));
      throw error;
    } finally {
      setLoading(false);
    }
  };


  const openCorrectionModal = (bid) => {
    setSelectedBid(bid);
    setNewBidValue(String(bid.monto));
    setCorrectionVisible(true);
  };

  const handleBidAction = async (bidId, action, data = null) => {
    if (bidId != null) setSavingCard({ type: "puja", id: bidId });
    setLoading(true);
    try {
      if (action === "create") {
        await createBid(data);
      } else if (action === "update") {
        await updateBid(bidId, data);
      } else if (action === "delete") {
        await deleteBid(bidId);
      }
      await loadPujas(bidPage);
      await loadListaCompletaPujas();
      if (action === "delete") {
        clearCardFeedback();
        setSelectedBidIds((prev) => prev.filter((id) => String(id) !== String(bidId)));
        showToast("Puja eliminada");
      } else if (action === "create") {
        clearCardFeedback();
        showToast("Puja creada");
      } else {
        flashSuccessCard("puja", bidId);
        showToast("Puja actualizada");
      }
    } catch (error) {
      clearCardFeedback();
      Alert.alert("Error", "No se pudo procesar la puja");
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSelectedBids = async (ids) => {
    const pujasPorId = new Map();
    for (const puja of bidsListaCompleta) pujasPorId.set(String(puja.id), puja);
    for (const puja of bids) pujasPorId.set(String(puja.id), puja);
    const pujasABorrar = (Array.isArray(ids) ? ids : [])
      .map((id) => pujasPorId.get(String(id)))
      .filter(Boolean);
    if (pujasABorrar.length === 0 || deletingSelectedBids) return;

    const cantidad = pujasABorrar.length;
    const ok = await confirmDialog(
      "Eliminar pujas",
      `¿Eliminar ${cantidad} puja${cantidad === 1 ? "" : "s"}?`
    );
    if (!ok) return;

    setDeletingSelectedBids(true);
    setLoading(true);
    const fallidos = [];
    const eliminados = [];
    try {
      for (const puja of pujasABorrar) {
        try {
          await deleteBid(puja.id);
          eliminados.push(puja.id);
        } catch (error) {
          fallidos.push({
            id: puja.id,
            nombre: etiquetaPuja(puja),
            mensaje: mensajeDeError(error, error?.message || "No se pudo eliminar"),
          });
        }
      }
      await loadPujas(bidPage);
      await loadListaCompletaPujas();
      setSelectedBidIds(fallidos.map((f) => f.id));
      if (fallidos.length === 0) {
        showToast(
          eliminados.length === 1
            ? "Puja eliminada"
            : `Se eliminaron ${eliminados.length} pujas`
        );
        return;
      }
      const detalle = fallidos
        .map((f) => `${f.nombre}: ${f.mensaje}`)
        .join("\n");
      const hechos =
        eliminados.length === 0
          ? "No se eliminó ninguna puja."
          : `Se eliminaron ${eliminados.length} puja${eliminados.length === 1 ? "" : "s"}.`;
      alertDialog("Eliminar pujas", `${hechos}\n\nNo se pudieron eliminar:\n${detalle}`);
    } finally {
      setDeletingSelectedBids(false);
      setLoading(false);
    }
  };

  const renderPagination = (page, totalPages, totalElements, onChangePage, label) => {
    if (!totalElements) return null;
    const canPrev = page > 0;
    const canNext = totalPages > 0 && page < totalPages - 1;
    return (
      <View style={styles.paginationRow}>
        <Text style={styles.paginationInfo}>
          Página {page + 1} de {Math.max(totalPages, 1)} · {totalElements} {label}
        </Text>
        <View style={styles.paginationButtons}>
          <Button
            mode="outlined"
            compact
            disabled={!canPrev}
            onPress={() => onChangePage(page - 1)}
          >
            Anterior
          </Button>
          <Button
            mode="outlined"
            compact
            disabled={!canNext}
            onPress={() => onChangePage(page + 1)}
          >
            Siguiente
          </Button>
        </View>
      </View>
    );
  };

  const openAddModal = () => {
    if (activeTab === 'remates') {
      setEditingAuction(null);
      setShowAuctionModal(true);
    } else if (activeTab === 'lotes') {
      setEditingLot(null);
      setShowLotModal(true);
    } else if (activeTab === 'usuarios') {
      setEditingUser({
        username: "",
        nombre: "",
        celular: "",
        ci: "",
        aprobado: false,
        visible: true,
        rol: 1,
      });
      setShowUserModal(true);
    } else if (activeTab === 'cabanas') {
      setEditingCabana(null);
      setShowCabanaModal(true);
    }
  };

  const renderSearchRow = (placeholder, query, setQuery, showAdd = false) => (
    <View style={styles.searchRow}>
      <Searchbar
        placeholder={placeholder}
        onChangeText={setQuery}
        value={query}
        style={styles.searchbar}
      />
      {showAdd && (
        <Button
          mode="contained"
          icon="plus"
          onPress={openAddModal}
          style={styles.addButton}
          contentStyle={styles.addButtonContent}
          labelStyle={styles.addButtonLabel}
          compact
        >
          Añadir
        </Button>
      )}
    </View>
  );

  const renderTabButton = (tabKey, title, icon) => (
    <Button
      mode={activeTab === tabKey ? "contained" : "outlined"}
      onPress={() => setActiveTab(tabKey)}
      style={[styles.tabButton, activeTab === tabKey && styles.activeTab]}
      icon={icon}
      compact
    >
      {title}
    </Button>
  );

  // Render Users Tabs
  const renderUsersTab = () => (
    <ScrollView contentContainerStyle={tabScrollContentStyle}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }>
      {renderSearchRow("Buscar usuarios...", userSearchQuery, setUserSearchQuery, true)}
      {users
        .filter((u) => {
          const q = userSearchQuery.toLowerCase();
          const username = String(u?.username || "").toLowerCase();
          const rol = String(u?.rol?.name || "").toLowerCase();
          return !q || username.includes(q) || rol.includes(q);
        })
        .filter((u) => u.visible !== false)
        .filter(
          (u) =>
            (u.rol?.id || u.rolId) !== 4 &&
            normalizeRolName(u.rol?.name) !== "SUPER_USUARIO"
        )
        .map(user => {
          const targetPriority = rolePriority(user.rol || user.rolId);
          const canManage = currentPriority > targetPriority;
          return (
            <Card key={user.id} style={getCardStyle(styles.card, "usuario", user.id)}>
              <Card.Content>
                <View style={styles.cardHeader}>
                  <View style={styles.userInfo}>
                    <Text style={styles.userName}>{user.username}</Text>
                    <Text style={styles.userEmail}>Rol: {user.rol?.name || "—"}</Text>
                    <Text style={styles.userEmail}>Nombre: {user.nombre || "—"}</Text>
                    <Text style={styles.userEmail}>Celular: {user.celular || "—"}</Text>
                    <Text style={styles.userEmail}>CI: {user.ci || "—"}</Text>
                    <View style={styles.chipContainer}>
                      <Chip
                        style={{
                          marginRight: 8,
                          marginBottom: 8,
                          backgroundColor: user.aprobado ? "#047857" : "#B45309",
                        }}
                        textStyle={styles.solidChipText}
                      >
                        {user.aprobado ? "Aprobado" : "Pendiente"}
                      </Chip>
                      <Chip
                        style={{
                          marginRight: 8,
                          marginBottom: 8,
                          backgroundColor: "#8A6D3D",
                        }}
                        textStyle={styles.solidChipText}
                      >
                        {user.rol?.name || "—"}
                      </Chip>
                    </View>
                  </View>

                  <View style={styles.actionButtons}>
                    {canManage && !user.aprobado && (
                      <>
                        <IconButton
                          icon="check"
                          iconColor={CattleColors.success}
                          accessibilityLabel="Aprobar usuario"
                          onPress={() => handleUserAction(user.id, 'approve', user)}
                        />
                        <IconButton
                          icon="close"
                          iconColor={CattleColors.error}
                          accessibilityLabel="Rechazar usuario"
                          onPress={() => handleUserAction(user.id, 'reject', user)}
                        />
                      </>
                    )}
                    {canManage && (
                      <IconButton
                        icon="pencil"
                        iconColor={CattleColors.info}
                        accessibilityLabel="Editar usuario"
                        onPress={() => {
                          setEditingUser({
                            ...user,
                            rol: user.rol?.id || user.rolId,
                          });
                          setShowUserModal(true);
                        }}
                      />
                    )}
                  </View>
                </View>
              </Card.Content>
            </Card>
          );
        })}
      {renderPagination(userPage, userTotalPages, userTotalElements, loadUser, "usuarios")}
    </ScrollView>
  );

  //-------------remates---------------
  const renderAuctionsTab = () => (
    <ScrollView contentContainerStyle={tabScrollContentStyle}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }>
      {renderSearchRow("Buscar prelances...", auctionSearchQuery, setAuctionSearchQuery, true)}
      {auctions
        .filter(a =>
          a.nombre.toLowerCase().includes(auctionSearchQuery.toLowerCase())
        ).filter(a => a.visible)
        .map(a => {
          const [fecha, hora] = (a.fecha || '').split('T');
          const [fechaFin, horaFin] = (a.fechaFin || '').split('T');
          const enVivo = isModoEnVivo(a);
          const finalizado = isRemateFinalizado(a.estado);
          const enPreparacion = isRemateEnPreparacion(a.estado);
          const cabanasLabel =
            (a.cabanas?.length ? a.cabanas : a.cabana ? [a.cabana] : [])
              .map((c) => c.nombre)
              .join(", ") || "—";

          return (
            <Card key={a.id} style={getCardStyle(stylesCardRemate.card, "remate", a.id)}>
              <Card.Content>
                {/* —— Cabecera —— */}
                <View style={stylesCardRemate.headerRow}>
                  <Text style={stylesCardRemate.title}>{a.nombre}</Text>
                  <View style={stylesCardRemate.headerActions}>
                    <IconButton
                      icon="pencil"
                      iconColor={CattleColors.info}
                      size={22}
                      onPress={async () => {
                        try {
                          const full = await getAuctionById(a.id);
                          setEditingAuction(full || a);
                        } catch (e) {
                          setEditingAuction(a);
                        }
                        setShowAuctionModal(true);
                      }}
                    />
                    <IconButton
                      icon="delete"
                      iconColor={CattleColors.error}
                      size={22}
                      onPress={() =>
                        handleAuctionAction(a.id, "update", { ...a, visible: false })
                      }
                    />
                  </View>
                </View>

                {/* Un solo chip de estado principal: Finalizado manda sobre el modo */}
                <View style={stylesCardRemate.chipRow}>
                  {finalizado ? (
                    <Chip
                      compact
                      icon="check-circle"
                      style={stylesCardRemate.chipFinalizado}
                      textStyle={styles.solidChipText}
                    >
                      Finalizado
                    </Chip>
                  ) : (
                    <Chip
                      compact
                      icon={enVivo ? "broadcast" : "format-list-bulleted"}
                      style={enVivo ? stylesCardRemate.chipVivo : stylesCardRemate.chipPrelance}
                      textStyle={styles.solidChipText}
                    >
                      {enVivo ? "En vivo · activo" : "Prelance · activo"}
                    </Chip>
                  )}
                  {!finalizado && a.estado?.trim() ? (
                    <Chip
                      compact
                      style={stylesCardRemate.chipEstado}
                      textStyle={styles.solidChipText}
                    >
                      {a.estado.trim()}
                    </Chip>
                  ) : null}
                </View>

                <RemateStageStepper
                  remate={a}
                  hint={hintForRemateStage(a)}
                />

                {/* —— 1. Datos —— */}
                <View style={stylesCardRemate.sectionBox}>
                  <Text style={stylesCardRemate.sectionLabel}>1 · Datos del remate</Text>
                  <Text style={stylesCardRemate.subtitle}>
                    Inicio: {fecha || "—"} {hora ? `· ${hora}` : ""}
                  </Text>
                  <Text style={stylesCardRemate.subtitle}>
                    Fin: {fechaFin || "—"} {horaFin ? `· ${horaFin}` : ""}
                  </Text>
                  <Text style={stylesCardRemate.subtitle}>
                    Cabaña(s): {cabanasLabel}
                  </Text>
                  <Text style={stylesCardRemate.subtitle}>
                    Tipo: {enVivo ? "Remate en vivo" : "Prelance"}
                  </Text>
                </View>

                {/* —— Si finalizado: solo resumen, sin operar —— */}
                {finalizado ? (
                  <View style={stylesCardRemate.sectionBox}>
                    <Text style={stylesCardRemate.sectionLabel}>2 · Reabrir</Text>
                    <Text style={stylesCardRemate.help}>
                      Está finalizado. Guardar el modo (En vivo / Prelance) no lo
                      reabre. Tenés que reabrirlo y después publicarlo.
                    </Text>
                    <Button
                      mode="contained"
                      icon="restore"
                      style={stylesCardRemate.modeBtn}
                      onPress={async () => {
                        const ok = await confirmDialog(
                          "Reabrir remate",
                          `¿Reabrir «${a.nombre}» a preparación? Después hay que Publicarlo para que se vea en la app.`
                        );
                        if (!ok) return;
                        try {
                          await reabrirAuction(a.id);
                          alertDialog(
                            "Reabierto",
                            "Ahora está en preparación. Tocá Publicar para activarlo."
                          );
                          await loadAuctions(auctionPage);
                        } catch (e) {
                          alertDialog(
                            "Error",
                            e?.message || "No se pudo reabrir"
                          );
                        }
                      }}
                    >
                      Reabrir remate
                    </Button>
                  </View>
                ) : (
                  <>
                    {/* —— 2. Modo —— */}
                    <View style={stylesCardRemate.sectionBox}>
                      <Text style={stylesCardRemate.sectionLabel}>2 · Cómo se opera</Text>
                      {enVivo ? (
                        <Text style={stylesCardRemate.help}>
                          Remate en vivo: acá abajo activás el lote que está en pista.
                        </Text>
                      ) : (
                        <>
                          <Text style={stylesCardRemate.help}>
                            Ahora es Prelance (lista). Para activar lotes en pantalla,
                            pasalo a Remate en vivo.
                          </Text>
                          <Button
                            mode="contained"
                            icon="broadcast"
                            style={stylesCardRemate.modeBtn}
                            onPress={async () => {
                              const ok = await confirmDialog(
                                "Pasar a remate en vivo",
                                `¿Cambiar «${a.nombre}» a modo En vivo? Después vas a poder Activar lotes en pista.`
                              );
                              if (!ok) return;
                              await handleAuctionAction(a.id, "update", {
                                ...a,
                                modoOperacion: "EN_VIVO",
                              });
                            }}
                          >
                            Cambiar a remate en vivo
                          </Button>
                        </>
                      )}
                    </View>

                    {/* —— 3. Pista (solo en vivo y no finalizado) —— */}
                    {enVivo && (
                      <View style={stylesCardRemate.sectionBoxHighlight}>
                        <Text style={stylesCardRemate.sectionLabel}>
                          3 · Operar pista
                        </Text>
                        <RemateEnVivoAdminCard
                          remate={a}
                          onUpdated={() => loadAuctions(auctionPage)}
                        />
                      </View>
                    )}

                    {/* —— Publicar (si está en preparación) —— */}
                    {enPreparacion && (
                      <View style={stylesCardRemate.sectionBox}>
                        <Text style={stylesCardRemate.sectionLabel}>
                          {enVivo ? "4" : "3"} · Publicar
                        </Text>
                        <Text style={stylesCardRemate.help}>
                          Está en preparación: no se ve en la app hasta publicarlo.
                        </Text>
                        <Button
                          mode="contained"
                          icon="earth"
                          style={stylesCardRemate.modeBtn}
                          onPress={async () => {
                            const ok = await confirmDialog(
                              "Publicar remate",
                              `¿Publicar «${a.nombre}»? Se verá en la app y se podrá pujar.`
                            );
                            if (!ok) return;
                            try {
                              await publicarAuction(a.id);
                              alertDialog("Publicado", "Ya está activo.");
                              await loadAuctions(auctionPage);
                            } catch (e) {
                              alertDialog(
                                "Error",
                                e?.message || "No se pudo publicar"
                              );
                            }
                          }}
                        >
                          Publicar remate
                        </Button>
                      </View>
                    )}

                    {/* —— Cierre —— */}
                    <View style={stylesCardRemate.sectionBox}>
                      <Text style={stylesCardRemate.sectionLabel}>
                        {enPreparacion
                          ? enVivo
                            ? "5"
                            : "4"
                          : enVivo
                            ? "4"
                            : "3"}{" "}
                        · Cierre
                      </Text>
                      <Button
                        mode="contained"
                        icon="stop-circle"
                        buttonColor="#C62828"
                        textColor="white"
                        style={stylesCardRemate.finishButton}
                        contentStyle={stylesCardRemate.finishButtonContent}
                        labelStyle={stylesCardRemate.finishButtonLabel}
                        onPress={() => handleFinalizarRemate(a)}
                      >
                        Finalizar remate
                      </Button>
                    </View>
                  </>
                )}
              </Card.Content>
            </Card>
          );
        })}
      {renderPagination(auctionPage, auctionTotalPages, auctionTotalElements, loadAuctions, "prelances")}
    </ScrollView>
  );
  //---------------------Lotes ----------------------------------
  const filteredLots = cattleLots.filter((l) => loteCoincideBusqueda(l, lotSearchQuery));
  const puedeEliminarLotes = isAdmin || isJefe;
  const rematesPorId = new Map(
    rematesForLotFilter
      .filter((r) => r?.id != null)
      .map((r) => [r.id, r])
  );
  const alcanceListaCompleta = puedeEliminarLotes && listaCompletaLista;
  const lotesParaSeleccion = (() => {
    const fuente = alcanceListaCompleta ? lotesListaCompleta : cattleLots;
    return fuente.filter((l) => {
      if (!loteCoincideBusqueda(l, lotSearchQuery)) return false;
      if (lotRemateFilter === "all") return true;
      return String(l.remate?.id ?? l.remateId) === String(lotRemateFilter);
    });
  })();
  const idsSeleccionables = lotesParaSeleccion
    .filter((l) =>
      loteSePuedeMarcarParaEliminar(
        l,
        isAdmin,
        isJefe,
        rematesPorId,
        lotesConPujas,
        pujasListas
      )
    )
    .map((l) => l.id);
  const seleccionados = selectedLotIds.filter((id) =>
    idsSeleccionables.some((seleccionable) => String(seleccionable) === String(id))
  );
  const todosMarcados =
    idsSeleccionables.length > 0 &&
    seleccionados.length === idsSeleccionables.length;
  const algunosMarcados = seleccionados.length > 0 && !todosMarcados;
  const idsSeleccionablesKey = idsSeleccionables.map(String).join(",");
  const seleccionBloqueada =
    deletingSelectedLots ||
    listaCompletaCargando ||
    (isJefe && pujasCargando);
  const hintSeleccion = listaCompletaCargando
    ? "Cargando la lista completa de lotes…"
    : alcanceListaCompleta
      ? "Marca todos los lotes que se pueden eliminar, no solo los de esta pantalla."
      : "Marca solo los lotes de esta página que se pueden eliminar.";

  useEffect(() => {
    setSelectedLotIds([]);
  }, [lotRemateFilter, activeTab]);

  useEffect(() => {
    const permitidos = new Set(
      idsSeleccionablesKey ? idsSeleccionablesKey.split(",") : []
    );
    setSelectedLotIds((prev) => {
      const next = prev.filter((id) => permitidos.has(String(id)));
      return next.length === prev.length ? prev : next;
    });
  }, [idsSeleccionablesKey]);

  const toggleLoteSeleccionado = (loteId, marcar) => {
    setSelectedLotIds((prev) => {
      const sinEste = prev.filter((id) => String(id) !== String(loteId));
      return marcar ? [...sinEste, loteId] : sinEste;
    });
  };

  const renderLotsTab = () => (
    <ScrollView contentContainerStyle={tabScrollContentStyle}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }>
      {renderSearchRow("Buscar lotes...", lotSearchQuery, setLotSearchQuery, true)}

      <Text style={styles.filterLabel}>Filtrar por prelance</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterChipsRow}
        style={styles.filterChipsScroll}
      >
        <Chip
          selected={lotRemateFilter === "all"}
          onPress={() => handleLotRemateFilter("all")}
          style={[
            styles.filterChip,
            lotRemateFilter === "all" && styles.filterChipOn,
          ]}
          textStyle={lotRemateFilter === "all" ? styles.solidChipText : undefined}
          showSelectedOverlay={false}
        >
          Todos
        </Chip>
        {rematesForLotFilter.map((r) => (
          <Chip
            key={r.id}
            selected={String(lotRemateFilter) === String(r.id)}
            onPress={() => handleLotRemateFilter(r.id)}
            style={[
              styles.filterChip,
              String(lotRemateFilter) === String(r.id) && styles.filterChipOn,
            ]}
            textStyle={
              String(lotRemateFilter) === String(r.id) ? styles.solidChipText : undefined
            }
            showSelectedOverlay={false}
          >
            {r.nombre}
          </Chip>
        ))}
      </ScrollView>

      {puedeEliminarLotes && listaCompletaError && (
        <Text style={styles.bulkWarningText}>
          No se pudo cargar la lista completa. «Seleccionar todos» marca solo esta página.
        </Text>
      )}
      {isJefe && pujasErrorEliminar && (
        <Text style={styles.bulkWarningText}>
          No se pudieron revisar las pujas. No se pueden marcar lotes para eliminar hasta poder comprobarlos.
        </Text>
      )}

      {puedeEliminarLotes && (
        <View style={styles.bulkBar}>
          <Pressable
            onPress={() =>
              setSelectedLotIds(todosMarcados ? [] : idsSeleccionables)
            }
            disabled={idsSeleccionables.length === 0 || seleccionBloqueada}
            style={styles.bulkSelectRow}
            accessibilityRole="checkbox"
            accessibilityState={{
              checked: todosMarcados,
              disabled: idsSeleccionables.length === 0 || seleccionBloqueada,
            }}
            accessibilityLabel={
              alcanceListaCompleta
                ? "Seleccionar todos los lotes que se pueden eliminar"
                : "Seleccionar todos los lotes de esta página que se pueden eliminar"
            }
          >
            <View pointerEvents="none">
              <Checkbox
                status={
                  todosMarcados
                    ? "checked"
                    : algunosMarcados
                      ? "indeterminate"
                      : "unchecked"
                }
                disabled={idsSeleccionables.length === 0 || seleccionBloqueada}
                color={CattleColors.primary}
              />
            </View>
            <View style={styles.bulkSelectTextWrap}>
              <Text style={styles.bulkSelectTitle}>Seleccionar todos</Text>
              <Text style={styles.bulkSelectHint}>
                {hintSeleccion}
              </Text>
            </View>
          </Pressable>
          <Text style={styles.bulkCountText}>
            {seleccionados.length === 0
              ? "Ningún lote seleccionado"
              : `${seleccionados.length} lote${seleccionados.length === 1 ? "" : "s"} seleccionado${seleccionados.length === 1 ? "" : "s"}`}
          </Text>
          <Button
            mode="contained"
            icon="delete"
            buttonColor={CattleColors.error}
            textColor={CattleColors.white}
            disabled={seleccionados.length === 0 || deletingSelectedLots}
            loading={deletingSelectedLots}
            onPress={() => handleDeleteSelectedLots(seleccionados)}
            style={styles.bulkDeleteButton}
            contentStyle={styles.bulkDeleteButtonContent}
            labelStyle={styles.bulkDeleteButtonLabel}
          >
            Eliminar seleccionados
          </Button>
        </View>
      )}

      {filteredLots.length === 0 && (
        <Text style={styles.emptyFilterText}>
          No hay lotes para este filtro
        </Text>
      )}

      {filteredLots.map(l => {
          const sePuedeMarcar = loteSePuedeMarcarParaEliminar(
            l,
            isAdmin,
            isJefe,
            rematesPorId,
            lotesConPujas,
            pujasListas
          );
          const marcado = selectedLotIds.some((id) => String(id) === String(l.id));
          return (
            <Card key={l.id} style={getCardStyle(styles.card, "lote", l.id)}>
              <Card.Content>
                <View style={styles.cardHeader}>
                  {puedeEliminarLotes && (
                    <Pressable
                      onPress={() => {
                        if (!sePuedeMarcar || seleccionBloqueada) return;
                        toggleLoteSeleccionado(l.id, !marcado);
                      }}
                      disabled={!sePuedeMarcar || seleccionBloqueada}
                      style={styles.lotCheckWrap}
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked: marcado,
                        disabled: !sePuedeMarcar || seleccionBloqueada,
                      }}
                      accessibilityLabel={
                        sePuedeMarcar
                          ? `Seleccionar ${etiquetaLote(l)}`
                          : `${etiquetaLote(l)} no se puede eliminar`
                      }
                    >
                      <View pointerEvents="none">
                        <Checkbox
                          status={marcado ? "checked" : "unchecked"}
                          disabled={!sePuedeMarcar || seleccionBloqueada}
                          color={CattleColors.primary}
                        />
                      </View>
                    </Pressable>
                  )}
                  <View style={{ flex: 1 }}>
                    {/* Nombre y raza */}
                    <Text style={styles.userName}>{l.nombre}</Text>
                    {l.raza ? (
                      <Text style={styles.userEmail}>Raza: {l.raza}</Text>
                    ) : null}
                    <LoteExtraInfo lote={l} mode="lines" />

                    {/* Información de precios */}
                    <View style={{ marginVertical: 5 }}>
                      <Text>Precio inicial: {l.precio} Bs</Text>
                      {/*<Text>Prelance: {l.prelance} Bs</Text>*/}
                      <Text>Puja mínima: {l.puja} Bs</Text>
                    </View>

                    {/* Estado */}
                    {/*<Chip style={{ marginTop: 5 }}>{l.estado || "SIN ESTADO"}</Chip>*/}

                    {/* Información de cabana/remate */}
                    <View style={{ marginTop: 10 }}>
                      <Text style={{ fontWeight: "bold" }}>Prelance:</Text>
                      <Text>{l.remate?.nombre}</Text>
                      <Text style={{ color: CattleColors.mediumGray }}>
                        Cabaña: {l.cabana?.nombre}
                      </Text>
                    </View>
                  </View>

                  {/* Botones de acción */}
                  <View style={styles.actionButtons}>
                    {!isJefe && (
                    <IconButton
                      icon="file-document-outline"
                      iconColor={CattleColors.primary}
                      accessibilityLabel="Contrato"
                      onPress={async () => {
                        const remateId = l.remate?.id ?? l.remateId;
                        if (!remateId) {
                          Alert.alert("Contrato", "Este lote no tiene prelance asociado.");
                          return;
                        }
                        setLoading(true);
                        try {
                          await generarContratoParaLote(remateId, l.id);
                        } catch (error) {
                          console.error(error);
                          Alert.alert(
                            "Contrato",
                            error?.message || "No se pudo generar el contrato."
                          );
                        } finally {
                          setLoading(false);
                        }
                      }}
                    />
                    )}
                    <IconButton
                      icon="pencil"
                      iconColor={CattleColors.info}
                      accessibilityLabel="Editar lote"
                      onPress={() => {
                        setEditingLot(l);
                        setShowLotModal(true);
                      }}
                    />
                    {(isAdmin || isJefe) && (
                    <IconButton
                      icon="delete"
                      iconColor={CattleColors.error}
                      accessibilityLabel="Eliminar lote"
                      onPress={async () => {
                        if (isJefe) {
                          const ok = await confirmDialog(
                            "Eliminar lote",
                            "¿Eliminar este lote? Dejará de verse. No se puede eliminar si ya tiene pujas o está cerrado."
                          );
                          if (!ok) return;
                          try {
                            await handleLotAction(l.id, "delete");
                          } catch {
                            // El aviso ya lo muestra handleLotAction.
                          }
                          return;
                        }
                        handleLotAction(l.id, "update", { ...l, visible: false });
                      }}
                    />
                    )}
                  </View>
                </View>
              </Card.Content>
            </Card>
          )
        })}
      {lotRemateFilter === "all" &&
        renderPagination(lotPage, lotTotalPages, lotTotalElements, loadLots, "lotes")}
      {lotRemateFilter !== "all" && lotTotalElements > 0 && (
        <Text style={styles.filterCountText}>
          {filteredLots.length} lote{filteredLots.length === 1 ? "" : "s"} en este prelance
        </Text>
      )}
    </ScrollView>
  );

  //--------------------cabanas -------------------------
  const renderCabanasTab = () => (
    <ScrollView contentContainerStyle={tabScrollContentStyle}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }>
      {renderSearchRow("Buscar cabañas...", cabanaSearchQuery, setCabanaSearchQuery, true)}
      {cabanas
        .filter(c =>
          c.nombre.toLowerCase().includes(cabanaSearchQuery.toLowerCase())
        )
        .filter(c => c.visible)
        .map(c => (
          <Card key={c.id} style={getCardStyle(styles.card, "cabana", c.id)}>
            <Card.Content>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{c.nombre}</Text>
                  <Text style={styles.userEmail}>Teléfono: {c.telefono}</Text>
                  <Text style={styles.userEmail}>
                    Responsable: {c.responsable?.nombre || c.responsable?.username || "Sin asignar"}
                  </Text>
                </View>

                <View style={styles.actionButtons}>
                  <IconButton
                    icon="pencil"
                    iconColor={CattleColors.info}
                    onPress={() => {
                      setEditingCabana(c);
                      setShowCabanaModal(true);
                    }}
                  />
                  <IconButton
                    icon="delete"
                    iconColor={CattleColors.error}
                    onPress={() =>
                      handleCabanaAction(c.id, "update", { ...c, visible: false })
                    }
                  />
                </View>
              </View>
            </Card.Content>
          </Card>
        ))}
      {renderPagination(cabanaPage, cabanaTotalPages, cabanaTotalElements, loadCabanas, "cabañas")}
    </ScrollView>
  );

  // -------------------pujas-----------------------------
  // ------------------- RENDER TAB PUJAS -----------------------------
  const pujasParaSeleccion = (() => {
    const fuente = bidsListaCompletaLista ? bidsListaCompleta : bids;
    return (Array.isArray(fuente) ? fuente : []).filter((b) =>
      pujaCoincideBusqueda(b, bidSearchQuery)
    );
  })();
  const idsPujasSeleccionables = pujasParaSeleccion.map((b) => b.id);
  const pujasSeleccionadas = selectedBidIds.filter((id) =>
    idsPujasSeleccionables.some((seleccionable) => String(seleccionable) === String(id))
  );
  const todasPujasMarcadas =
    idsPujasSeleccionables.length > 0 &&
    pujasSeleccionadas.length === idsPujasSeleccionables.length;
  const algunasPujasMarcadas =
    pujasSeleccionadas.length > 0 && !todasPujasMarcadas;
  const idsPujasSeleccionablesKey = idsPujasSeleccionables.map(String).join(",");
  const seleccionPujasBloqueada =
    deletingSelectedBids || bidsListaCompletaCargando;
  const hintSeleccionPujas = bidsListaCompletaCargando
    ? "Cargando la lista completa de pujas…"
    : bidsListaCompletaLista
      ? "Marca todas las pujas del listado actual, de todas las páginas."
      : "Marca solo las pujas de esta página.";

  useEffect(() => {
    setSelectedBidIds([]);
  }, [activeTab, bidSearchQuery]);

  useEffect(() => {
    const permitidos = new Set(
      idsPujasSeleccionablesKey ? idsPujasSeleccionablesKey.split(",") : []
    );
    setSelectedBidIds((prev) => {
      const next = prev.filter((id) => permitidos.has(String(id)));
      return next.length === prev.length ? prev : next;
    });
  }, [idsPujasSeleccionablesKey]);

  const togglePujaSeleccionada = (pujaId, marcar) => {
    setSelectedBidIds((prev) => {
      const sinEsta = prev.filter((id) => String(id) !== String(pujaId));
      return marcar ? [...sinEsta, pujaId] : sinEsta;
    });
  };

  const renderBidsTab = () => (
    <ScrollView contentContainerStyle={tabScrollContentStyle}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }>
      {renderSearchRow("Buscar por monto...", bidSearchQuery, setBidSearchQuery)}

      {bidsListaCompletaError && (
        <Text style={styles.bulkWarningText}>
          No se pudo cargar la lista completa. «Seleccionar todos» marca solo esta página.
        </Text>
      )}

      <View style={styles.bulkBar}>
        <Pressable
          onPress={() =>
            setSelectedBidIds(todasPujasMarcadas ? [] : idsPujasSeleccionables)
          }
          disabled={idsPujasSeleccionables.length === 0 || seleccionPujasBloqueada}
          style={styles.bulkSelectRow}
          accessibilityRole="checkbox"
          accessibilityState={{
            checked: todasPujasMarcadas,
            disabled: idsPujasSeleccionables.length === 0 || seleccionPujasBloqueada,
          }}
          accessibilityLabel={
            bidsListaCompletaLista
              ? "Seleccionar todas las pujas del listado"
              : "Seleccionar todas las pujas de esta página"
          }
        >
          <View pointerEvents="none">
            <Checkbox
              status={
                todasPujasMarcadas
                  ? "checked"
                  : algunasPujasMarcadas
                    ? "indeterminate"
                    : "unchecked"
              }
              disabled={idsPujasSeleccionables.length === 0 || seleccionPujasBloqueada}
              color={CattleColors.primary}
            />
          </View>
          <View style={styles.bulkSelectTextWrap}>
            <Text style={styles.bulkSelectTitle}>Seleccionar todos</Text>
            <Text style={styles.bulkSelectHint}>
              {hintSeleccionPujas}
            </Text>
          </View>
        </Pressable>
        <Text style={styles.bulkCountText}>
          {pujasSeleccionadas.length === 0
            ? "Ninguna puja seleccionada"
            : `${pujasSeleccionadas.length} puja${pujasSeleccionadas.length === 1 ? "" : "s"} seleccionada${pujasSeleccionadas.length === 1 ? "" : "s"}`}
        </Text>
        <Button
          mode="contained"
          icon="delete"
          buttonColor={CattleColors.error}
          textColor={CattleColors.white}
          disabled={pujasSeleccionadas.length === 0 || deletingSelectedBids}
          loading={deletingSelectedBids}
          onPress={() => handleDeleteSelectedBids(pujasSeleccionadas)}
          style={styles.bulkDeleteButton}
          contentStyle={styles.bulkDeleteButtonContent}
          labelStyle={styles.bulkDeleteButtonLabel}
        >
          Eliminar seleccionados
        </Button>
      </View>

      {(Array.isArray(bids) ? bids : [])
        .filter((b) => pujaCoincideBusqueda(b, bidSearchQuery))
        .map(b => {
        const marcada = selectedBidIds.some((id) => String(id) === String(b.id));
        return (

          <Card key={b.id} style={getCardStyle(styles.card, "puja", b.id)}>
            <Card.Content>
              <View style={styles.cardHeader}>
                <Pressable
                  onPress={() => {
                    if (seleccionPujasBloqueada) return;
                    togglePujaSeleccionada(b.id, !marcada);
                  }}
                  disabled={seleccionPujasBloqueada}
                  style={styles.lotCheckWrap}
                  accessibilityRole="checkbox"
                  accessibilityState={{
                    checked: marcada,
                    disabled: seleccionPujasBloqueada,
                  }}
                  accessibilityLabel={`Seleccionar ${etiquetaPuja(b)}`}
                >
                  <View pointerEvents="none">
                    <Checkbox
                      status={marcada ? "checked" : "unchecked"}
                      disabled={seleccionPujasBloqueada}
                      color={CattleColors.primary}
                    />
                  </View>
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>
                    Lote {b.lote?.numLote}: {b.lote?.nombre}
                  </Text>

                  <Text style={[styles.userEmail, { fontWeight: 'bold', color: CattleColors.primary }]}>
                    {b.lote?.remate?.nombre}
                  </Text>

                  <Text style={styles.userEmail}>
                    Oferta: {b.monto != null ? `${Number(b.monto).toLocaleString("es-BO")} Bs` : "—"}
                  </Text>
                </View>

                {/* BOTONES DE ACCIÓN */}
                <View style={styles.actionButtons}>
                  <IconButton
                    icon="delete"
                    iconColor={CattleColors.error}
                    accessibilityLabel="Eliminar puja"
                    onPress={async () => {
                      const ok = await confirmDialog(
                        "Eliminar puja",
                        "¿Eliminar esta puja?"
                      );
                      if (!ok) return;
                      try {
                        await handleBidAction(b.id, "delete");
                      } catch {
                        // El aviso ya lo muestra handleBidAction.
                      }
                    }}
                  />

                  {/* NUEVO BOTÓN: MODIFICAR MONTO */}
                  <IconButton
                    icon="pencil"
                    iconColor={CattleColors.warning}
                    onPress={() => openCorrectionModal(b)}
                  />
                </View>
              </View>
            </Card.Content>
          </Card>
        )
      })}
      {renderPagination(bidPage, bidTotalPages, bidTotalElements, loadPujas, "pujas")}
    </ScrollView>
  );

  const renderReportsTab = () => (
    <RematesScreen />
  );

  const isInitialLoading =
    loading &&
    users.length === 0 &&
    auctions.length === 0 &&
    cattleLots.length === 0 &&
    cabanas.length === 0 &&
    bids.length === 0;

  if (isInitialLoading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color={CattleColors.primary} />
        <Text style={styles.loadingText}>Cargando panel...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
        <AppHeader
          title={
            isJefe
              ? "Panel jefe de corrales"
                : isAdminCabana
                ? normalizeRolName(rolName) === "CABANERO"
                  ? "Panel dueño de cabaña"
                  : "Panel administrador de cabaña"
                : isPersonalCabana
                  ? "Panel ayudante de cabaña"
                  : "Panel administrador"
          }
          onMenu={() => setMenuVisible(true)}
          onLogout={async () => {
            try {
              await endSession();
            } finally {
              navigation.reset({
                index: 0,
                routes: [{ name: "Login" }],
              });
            }
          }}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabsContainer} contentContainerStyle={styles.tabsContent}>
          {isAdmin && renderTabButton('usuarios', 'Usuarios', 'account')}
          {(isAdmin || isAdminCabana) && renderTabButton('remates', 'Prelances', 'calendar')}
          {renderTabButton('lotes', 'Lotes', 'cow')}
          {isAdmin && renderTabButton('cabanas', 'Cabañas', 'home')}
          {isAdmin && renderTabButton('pujas', 'Pujas', 'gavel')}
          {isAdmin && renderTabButton('reportes', 'Reportes', 'chart-line')}
          {isAdmin && (
            <Button
              mode="outlined"
              icon="clipboard-text-clock"
              onPress={() => navigation.navigate("BitacoraAdjudicacion")}
              style={styles.tabButton}
            >
              Bitácora
            </Button>
          )}

        </ScrollView>

        <View style={styles.contentContainer}>
          {isAdmin && activeTab === 'usuarios' && renderUsersTab()}
          {(isAdmin || isAdminCabana) && activeTab === 'remates' && renderAuctionsTab()}
          {activeTab === 'lotes' && renderLotsTab()}
          {isAdmin && activeTab === 'cabanas' && renderCabanasTab()}
          {isAdmin && activeTab === 'pujas' && renderBidsTab()}
          {isAdmin && activeTab === 'reportes' && renderReportsTab()}

        </View>

        <Portal>
          {/* 🧑 Modal de Usuario */}
          <Modal
            visible={showUserModal}
            onDismiss={() => {
              if (modalSaving) return;
              setShowUserModal(false);
            }}
            contentContainerStyle={styles.modalWrapper}
          >
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              style={styles.modal}
            >
              <Title style={styles.modalTitle}>
                {editingUser?.id ? "Editar Usuario" : "Crear Usuario"}
              </Title>

              <ScrollView
                style={styles.modalScrollView}
                contentContainerStyle={styles.modalScroll}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                showsVerticalScrollIndicator
                bounces={false}
              >
                <TextInput
                  label="Nombre de usuario"
                  style={styles.input}
                  value={editingUser?.username || ""}
                  onChangeText={(text) =>
                    setEditingUser((prev) => ({ ...(prev || {}), username: text }))
                  }
                />

                {!editingUser?.id && (
                  <TextInput
                    label="Contraseña"
                    style={styles.input}
                    secureTextEntry
                    value={editingUser?.password || ""}
                    onChangeText={(text) =>
                      setEditingUser((prev) => ({ ...(prev || {}), password: text }))
                    }
                  />
                )}

                <TextInput
                  label="Nombre"
                  style={styles.input}
                  value={editingUser?.nombre || ""}
                  onChangeText={(text) =>
                    setEditingUser((prev) => ({ ...(prev || {}), nombre: text }))
                  }
                />

                <TextInput
                  label="Celular"
                  style={styles.input}
                  keyboardType="phone-pad"
                  value={editingUser?.celular || ""}
                  onChangeText={(text) =>
                    setEditingUser((prev) => ({ ...(prev || {}), celular: text }))
                  }
                />

                <TextInput
                  label="CI"
                  style={styles.input}
                  keyboardType="numeric"
                  value={editingUser?.ci || ""}
                  onChangeText={(text) =>
                    setEditingUser((prev) => ({ ...(prev || {}), ci: text }))
                  }
                />

                <View style={styles.modalSwitchRow}>
                  <Text>Aprobado:</Text>
                  <Switch
                    value={editingUser?.aprobado || false}
                    onValueChange={(value) =>
                      setEditingUser((prev) => ({ ...(prev || {}), aprobado: value }))
                    }
                  />
                </View>

                {editableRoleOptions.length > 0 && (
                  <>
                    <Text style={styles.modalSectionLabel}>Rol</Text>
                    <RadioButton.Group
                      onValueChange={(value) =>
                        setEditingUser((prev) => ({
                          ...(prev || {}),
                          rol: value,
                        }))
                      }
                      value={editingUser?.rol || null}
                    >
                      {editableRoleOptions.map((r) => (
                        <List.Item
                          key={r.id}
                          title={r.name}
                          onPress={() =>
                            setEditingUser((prev) => ({
                              ...(prev || {}),
                              rol: r.id,
                            }))
                          }
                          right={() => <RadioButton value={r.id} />}
                          style={styles.modalSelectItem}
                        />
                      ))}
                    </RadioButton.Group>
                  </>
                )}

                <View style={styles.modalSwitchRow}>
                  <Text>Visible:</Text>
                  <Switch
                    value={editingUser?.visible ?? true}
                    onValueChange={(value) =>
                      setEditingUser((prev) => ({ ...(prev || {}), visible: value }))
                    }
                  />
                </View>
              </ScrollView>

              <View style={styles.modalFooter}>
                <Button
                  mode="contained"
                  loading={modalSaving}
                  disabled={modalSaving}
                  onPress={async () => {
                    setModalSaving(true);
                    try {
                      if (editingUser?.id) {
                        await handleUserAction(editingUser.id, "update", editingUser);
                      } else {
                        if (!editingUser?.password) {
                          Alert.alert(
                            "Error",
                            "La contraseña es obligatoria al crear un usuario"
                          );
                          return;
                        }
                        await handleUserAction(null, "create", editingUser);
                      }

                      setShowUserModal(false);
                      setEditingUser(null);
                    } catch (error) {
                      console.error(error);
                    } finally {
                      setModalSaving(false);
                    }
                  }}
                >
                  {modalSaving ? "Guardando…" : "Guardar"}
                </Button>
              </View>
            </KeyboardAvoidingView>
          </Modal>
          {/* 📦 Modal de Remate */}
          <AuctionModal
            visible={showAuctionModal}
            onDismiss={() => {
              if (modalSaving) return;
              setShowAuctionModal(false);
            }}
            saving={modalSaving}

            onSave={async (auctionData) => {
              setModalSaving(true);
              try {
                /*
                 * Guardamos los datos especiales del banner
                 */
                const bannerFile = auctionData.bannerFile;
                const bannerDeleted = auctionData.bannerDeleted;

                /*
                 * Quitamos estas propiedades antes de enviar
                 * el remate al backend.
                 */
                const { bannerFile: _, bannerDeleted: __, reglaIncremento, ...rest } = auctionData;

                // El prelance se guarda sin la regla. La regla va en un endpoint aparte
                // para no perderla ni disparar 403 del proxy con JSON anidado.
                const remateData = {
                  id: rest.id,
                  nombre: rest.nombre,
                  estado: rest.estado,
                  fecha: rest.fecha,
                  fechaFin: rest.fechaFin,
                  urlListaLotes: rest.urlListaLotes || null,
                  visible: rest.visible !== false,
                  bannerUrl: rest.bannerUrl || null,
                  cabana: rest.cabana?.id ? { id: rest.cabana.id } : null,
                  // Todas las cabañas del remate; `cabana` queda como la principal.
                  ...(Array.isArray(rest.cabanas)
                    ? { cabanas: rest.cabanas.map((c) => ({ id: c.id })) }
                    : {}),
                  modoOperacion: rest.modoOperacion || "PRELANCE",
                  urlTransmision: rest.urlTransmision || null,
                  comisionCompra:
                    rest.comisionCompra != null && Number.isFinite(Number(rest.comisionCompra))
                      ? Number(rest.comisionCompra)
                      : null,
                  jefesCorrales: Array.isArray(rest.jefesCorrales)
                    ? rest.jefesCorrales.map((j) => ({ id: j.id }))
                    : [],
                };

                /*
                 * ==========================
                 * 1. GUARDAR REMATE
                 * ==========================
                 */

                const savedAuction = await handleAuctionAction(
                  remateData.id || null,
                  remateData.id ? 'update' : 'create',
                  remateData
                );

                /*
                 * El ID puede venir del objeto retornado
                 */
                const remateId =
                  savedAuction?.id || remateData.id;

                if (!remateId) {
                  throw new Error('No se obtuvo el ID del prelance.');
                }

                const savedWithRegla = await updateAuctionRegla(
                  remateId,
                  reglaIncremento ?? null
                );
                if (reglaIncremento && !savedWithRegla?.reglaIncremento) {
                  throw new Error(
                    'El servidor no guardó la regla de incrementos. Redeployá el backend actualizado.'
                  );
                }

                /*
                 * ==========================
                 * 2. ELIMINAR BANNER
                 * ==========================
                 */

                if (bannerDeleted) {
                  await authFetch(
                    `${apiBaseUrl}/api/remates/${remateId}/banner`,
                    { method: "DELETE" }
                  );
                }

                /*
                 * ==========================
                 * 3. SUBIR / ACTUALIZAR BANNER
                 * ==========================
                 */

                if (bannerFile) {
                  const formData = new FormData();
                  // Expo 57+ (winter fetch) no acepta { uri, name, type };
                  // hay que enviar un File/Blob real.
                  const file = new File(bannerFile.uri);
                  const fileName =
                    bannerFile.name || file.name || `banner-${Date.now()}.jpg`;

                  formData.append('file', file, fileName);

                  /*
                   * Si el remate es nuevo usamos POST.
                   * Si ya existía usamos PUT.
                   */

                  const method = remateData.id
                    ? 'PUT'
                    : 'POST';

                  const response = await authFetch(
                    `${apiBaseUrl}/api/remates/${remateId}/banner`,
                    {
                      method,
                      body: formData,
                    }
                  );

                  if (!response.ok) {
                    throw new Error(
                      'No se pudo guardar el banner.'
                    );
                  }
                }

                /*
                 * ==========================
                 * 4. CERRAR MODAL
                 * ==========================
                 */

                setShowAuctionModal(false);
                setEditingAuction(null);

              } catch (error) {
                console.error(
                  'Error guardando remate:',
                  error
                );

                Alert.alert(
                  'Error',
                  error.message ||
                  'No se pudo guardar el prelance.'
                );
              } finally {
                setModalSaving(false);
              }
            }}

            editingAuction={editingAuction}
            cabanas={cabanasForSelect}
            jefes={jefesCorrales}
          />



          {/* 🐂 Modal de Lote */}
          <Modal
            visible={showLotModal}
            onDismiss={() => {
              if (modalSaving) return;
              setShowLotModal(false);
            }}
            contentContainerStyle={styles.modalWrapper}
          >
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              style={styles.modal}
            >
              <Title style={styles.modalTitle}>
                {editingLot ? "Editar Lote" : "Crear Lote"}
              </Title>

              <ScrollView
                style={styles.modalScrollView}
                contentContainerStyle={styles.modalScroll}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                showsVerticalScrollIndicator
                bounces={false}
              >
                <TextInput
                  label="Nombre del lote"
                  style={styles.input}
                  value={editingLot?.nombre || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, nombre: text }))
                  }
                />

                <TextInput
                  label="Raza"
                  style={styles.input}
                  value={editingLot?.raza || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, raza: text }))
                  }
                />

                <Text style={styles.modalSectionLabel}>Modo de venta / puja</Text>
                <RadioButton.Group
                  onValueChange={(value) =>
                    setEditingLot((prev) => ({
                      ...(prev || {}),
                      modoVenta: normalizeModoVenta(value),
                    }))
                  }
                  value={normalizeModoVenta(editingLot?.modoVenta)}
                >
                  {MODOS_VENTA.map((m) => (
                    <List.Item
                      key={m.value}
                      title={m.label}
                      description={m.hint}
                      onPress={() =>
                        setEditingLot((prev) => ({
                          ...(prev || {}),
                          modoVenta: m.value,
                        }))
                      }
                      left={() => (
                        <RadioButton
                          value={m.value}
                          status={
                            normalizeModoVenta(editingLot?.modoVenta) === m.value
                              ? "checked"
                              : "unchecked"
                          }
                        />
                      )}
                    />
                  ))}
                </RadioButton.Group>

                <TextInput
                  label={
                    normalizeModoVenta(editingLot?.modoVenta) === "AL_PESO"
                      ? "Precio inicial (Bs/kg)"
                      : normalizeModoVenta(editingLot?.modoVenta) === "POR_BULTO"
                        ? "Precio unitario (Bs/animal)"
                        : "Precio inicial (Bs)"
                  }
                  style={styles.input}
                  keyboardType="numeric"
                  value={editingLot?.precio?.toString() || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => {
                      const n = parseFloat(String(text).replace(",", ".")) || 0;
                      const modo = normalizeModoVenta(prev?.modoVenta);
                      return {
                        ...prev,
                        precio: n,
                        ...(modo === "AL_PESO" ? { precioPorKg: n } : {}),
                      };
                    })
                  }
                />

                <TextInput
                  label="Número de lote"
                  style={styles.input}
                  value={editingLot?.numLote?.toString() || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({
                      ...prev,
                      numLote: text || 0,
                    }))
                  }
                />

                <TextInput
                  label="Orden de salida (1 = primero)"
                  style={styles.input}
                  keyboardType="numeric"
                  value={
                    editingLot?.ordenSalida != null
                      ? String(editingLot.ordenSalida)
                      : ""
                  }
                  onChangeText={(text) => {
                    const n = parseInt(String(text).replace(/[^\d]/g, ""), 10);
                    setEditingLot((prev) => ({
                      ...prev,
                      ordenSalida: Number.isFinite(n) ? n : null,
                    }));
                  }}
                  placeholder="Ej: 1, 2, 3…"
                />

                <TextInput
                  label="Imagen en vivo (URL)"
                  style={styles.input}
                  value={editingLot?.video || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, video: text }))
                  }
                  placeholder="https://camara.../snapshot.jpg"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                <TextInput
                  label="Cantidad de animales"
                  style={styles.input}
                  value={editingLot?.cantidadAnimales || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, cantidadAnimales: text }))
                  }
                  placeholder="Ej: 5 (vacas)"
                />

                <TextInput
                  label="Cantidad de animales (número)"
                  style={styles.input}
                  keyboardType="numeric"
                  value={
                    editingLot?.cantidadCabezas != null
                      ? String(editingLot.cantidadCabezas)
                      : ""
                  }
                  onChangeText={(text) => {
                    const n = parseInt(String(text).replace(/[^\d]/g, ""), 10);
                    setEditingLot((prev) => ({
                      ...prev,
                      cantidadCabezas: Number.isFinite(n) ? n : null,
                    }));
                  }}
                  placeholder="Ej: 4"
                />

                {normalizeModoVenta(editingLot?.modoVenta) === "AL_PESO" && (
                  <>
                    <TextInput
                      label="Peso total del lote (kg)"
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={
                        editingLot?.pesoTotalKg != null
                          ? String(editingLot.pesoTotalKg)
                          : ""
                      }
                      onChangeText={(text) =>
                        setEditingLot((prev) => {
                          const pesoTotalKg =
                            parseFloat(String(text).replace(",", ".")) || null;
                          const cant = Number(prev?.cantidadCabezas);
                          const pesoPromedioKg =
                            pesoTotalKg != null &&
                            Number.isFinite(cant) &&
                            cant > 0
                              ? Number((pesoTotalKg / cant).toFixed(4))
                              : prev?.pesoPromedioKg ?? null;
                          return { ...prev, pesoTotalKg, pesoPromedioKg };
                        })
                      }
                      placeholder="Ej: 2505"
                    />
                    <TextInput
                      label="Peso unitario promedio (kg)"
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={
                        editingLot?.pesoPromedioKg != null
                          ? String(editingLot.pesoPromedioKg)
                          : ""
                      }
                      onChangeText={(text) =>
                        setEditingLot((prev) => {
                          const pesoPromedioKg =
                            parseFloat(String(text).replace(",", ".")) || null;
                          const cant = Number(prev?.cantidadCabezas);
                          const pesoTotalKg =
                            pesoPromedioKg != null &&
                            Number.isFinite(cant) &&
                            cant > 0
                              ? Number((pesoPromedioKg * cant).toFixed(4))
                              : prev?.pesoTotalKg ?? null;
                          return { ...prev, pesoPromedioKg, pesoTotalKg };
                        })
                      }
                      placeholder="Ej: 626.25"
                    />
                  </>
                )}

                {normalizeModoVenta(editingLot?.modoVenta) === "NORMAL" && (
                  <>
                    <TextInput
                      label="Peso promedio (kg)"
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={
                        editingLot?.pesoPromedioKg != null
                          ? String(editingLot.pesoPromedioKg)
                          : ""
                      }
                      onChangeText={(text) =>
                        setEditingLot((prev) => ({
                          ...prev,
                          pesoPromedioKg:
                            parseFloat(text.replace(",", ".")) || null,
                        }))
                      }
                      placeholder="Ej: 626.25"
                    />
                    <TextInput
                      label="Precio por kg (Bs)"
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={
                        editingLot?.precioPorKg != null
                          ? String(editingLot.precioPorKg)
                          : ""
                      }
                      onChangeText={(text) =>
                        setEditingLot((prev) => ({
                          ...prev,
                          precioPorKg:
                            parseFloat(text.replace(",", ".")) || null,
                        }))
                      }
                      placeholder="Ej: 21.50"
                    />
                  </>
                )}

                <TextInput
                  label="Clase"
                  style={styles.input}
                  value={editingLot?.clase || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, clase: text }))
                  }
                  placeholder="Ej: toro"
                />

                <TextInput
                  label="Edad"
                  style={styles.input}
                  value={editingLot?.edad || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, edad: text }))
                  }
                  placeholder="Ej: 5 años"
                />

                <TextInput
                  label="Lugar de procedencia"
                  style={styles.input}
                  value={editingLot?.lugarProcedencia || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, lugarProcedencia: text }))
                  }
                  placeholder="Ej: Trinidad (Beni)"
                />

                <TextInput
                  label="Hora de llegada"
                  style={styles.input}
                  value={editingLot?.horaLlegada || ""}
                  onChangeText={(text) =>
                    setEditingLot((prev) => ({ ...prev, horaLlegada: text }))
                  }
                  placeholder="Ej: 05:00"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                {/* Selectores con búsqueda: no se descontrolan con muchas opciones */}
                <Text style={styles.modalSectionLabel}>Cabaña</Text>
                <SearchableRadioList
                  items={cabanasParaLote}
                  value={editingLot?.cabana?.id || null}
                  searchPlaceholder="Buscar cabaña"
                  emptyText="No hay cabañas disponibles"
                  onChange={(id, item) =>
                    setEditingLot((prev) => ({
                      ...prev,
                      cabana: item
                        ? { id: item.id, nombre: item.nombre }
                        : { id },
                    }))
                  }
                />

                <Text style={styles.modalSectionLabel}>Prelance</Text>
                <SearchableRadioList
                  items={rematesForLotFilter}
                  value={editingLot?.remate?.id || null}
                  searchPlaceholder="Buscar prelance"
                  emptyText="No hay prelances disponibles"
                  onChange={(id, item) =>
                    setEditingLot((prev) => {
                      // Si la cabaña elegida no participa en el nuevo remate, hay que volver a elegirla.
                      const permitidas = cabanasDeRemate(
                        rematesForLotFilter.find((r) => String(r.id) === String(id))
                      );
                      const cabanaOk =
                        permitidas.length === 0 ||
                        permitidas.some((c) => c.id === prev?.cabana?.id);
                      return {
                        ...prev,
                        cabana: cabanaOk ? prev?.cabana : null,
                        remate: item
                          ? { id: item.id, nombre: item.nombre }
                          : { id },
                      };
                    })
                  }
                />
              </ScrollView>

              <View style={styles.modalFooter}>
                <Button
                  mode="contained"
                  loading={modalSaving}
                  disabled={modalSaving}
                  onPress={async () => {
                    setModalSaving(true);
                    try {
                      if (editingLot?.id) {
                        await handleLotAction(editingLot.id, "update", editingLot);
                      } else {
                        await handleLotAction(null, "create", editingLot);
                      }

                      setShowLotModal(false);
                      setEditingLot(null);
                    } catch (error) {
                      console.error(error);
                    } finally {
                      setModalSaving(false);
                    }
                  }}
                >
                  {modalSaving ? "Guardando…" : "Guardar"}
                </Button>
              </View>
            </KeyboardAvoidingView>
          </Modal>

          {/* Modal de cabañas */}
          <Modal
            visible={showCabanaModal}
            onDismiss={() => {
              if (modalSaving) return;
              setShowCabanaModal(false);
            }}
            contentContainerStyle={styles.modalWrapper}
          >
            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              style={styles.modal}
            >
              <Title style={styles.modalTitle}>
                {editingCabana ? "Editar Cabaña" : "Crear Cabaña"}
              </Title>

              <ScrollView
                style={styles.modalScrollView}
                contentContainerStyle={styles.modalScroll}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                showsVerticalScrollIndicator
                bounces={false}
              >
                <TextInput
                  label="Nombre de la cabaña"
                  style={styles.input}
                  value={editingCabana?.nombre || ""}
                  onChangeText={(text) =>
                    setEditingCabana((prev) => ({ ...prev, nombre: text }))
                  }
                />

                <TextInput
                  label="Teléfono"
                  style={styles.input}
                  value={editingCabana?.telefono || ""}
                  onChangeText={(text) =>
                    setEditingCabana((prev) => ({ ...prev, telefono: text }))
                  }
                />

                <Text style={styles.modalSectionLabel}>Responsable (CABAÑERO)</Text>
                <SearchableRadioList
                  items={cabaneros}
                  value={editingCabana?.responsable?.id || null}
                  getLabel={(u) => (u?.nombre ? `${u.nombre} — ${u.username}` : u?.username)}
                  searchPlaceholder="Buscar cabañero"
                  emptyText="No hay usuarios con rol CABAÑERO. Creá uno en Usuarios."
                  onChange={(id, item) =>
                    setEditingCabana((prev) => ({
                      ...prev,
                      responsable: item
                        ? { id: item.id, nombre: item.nombre, username: item.username }
                        : { id },
                    }))
                  }
                />
              </ScrollView>

              <View style={styles.modalFooter}>
                <Button
                  mode="contained"
                  loading={modalSaving}
                  disabled={modalSaving || !editingCabana?.responsable?.id}
                  onPress={async () => {
                    setModalSaving(true);
                    try {
                      if (editingCabana?.id) {
                        await handleCabanaAction(
                          editingCabana.id,
                          "update",
                          editingCabana
                        );
                      } else {
                        await handleCabanaAction(null, "create", editingCabana);
                      }
                      setShowCabanaModal(false);
                      setEditingCabana(null);
                    } catch (error) {
                      console.error(error);
                    } finally {
                      setModalSaving(false);
                    }
                  }}
                >
                  {modalSaving ? "Guardando…" : "Guardar"}
                </Button>
              </View>
            </KeyboardAvoidingView>
          </Modal>
          <BidCorrectionModal
            visible={correctionVisible}
            onDismiss={() => setCorrectionVisible(false)}
            onCorrect={() => {
              loadPujas(bidPage);
              showToast("Puja actualizada");
            }}
            id={selectedBid?.id}
            remateId={selectedBid?.lote?.remate?.id ?? selectedBid?.lote?.remateId}
            loteId={selectedBid?.lote?.id}
            initialValue={selectedBid?.monto}
          />
        </Portal>

        <SideMenu
          visible={menuVisible}
          onClose={() => setMenuVisible(false)}
          navigation={navigation}
          isAdmin={isAdmin || isJefe || isPersonalCabana}
        />
        {loading && (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="large" color={CattleColors.primary} />
          </View>
        )}
        <Snackbar
          visible={snackbar.visible}
          onDismiss={() => setSnackbar({ visible: false, message: "" })}
          duration={3200}
          style={styles.snackbar}
        >
          {snackbar.message}
        </Snackbar>
      </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: CattleColors.neutral,
  },
  title: { fontSize: 24, fontWeight: 'bold', textAlign: 'center', color: CattleColors.primary, marginBottom: 20, paddingHorizontal: 20 },
  tabsContainer: { maxHeight: 60, marginBottom: 10 },
  tabsContent: { paddingHorizontal: 20, alignItems: 'center' },
  tabButton: { marginRight: 10, borderRadius: 20 },
  activeTab: { backgroundColor: CattleColors.primary },
  contentContainer: { flex: 1, paddingHorizontal: 20 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    gap: 8,
  },
  searchbar: { flex: 1, backgroundColor: CattleColors.white },
  filterLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: CattleColors.mediumGray,
    marginBottom: 8,
  },
  filterChipsScroll: {
    marginBottom: 12,
    maxHeight: 44,
  },
  filterChipsRow: {
    alignItems: "center",
    paddingRight: 8,
    gap: 8,
  },
  solidChipText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  filterChipOn: {
    backgroundColor: "#1F7A54",
  },
  filterChip: {
    marginRight: 4,
    backgroundColor: CattleColors.white,
  },
  emptyFilterText: {
    textAlign: "center",
    color: CattleColors.mediumGray,
    marginVertical: 24,
  },
  bulkBar: {
    backgroundColor: CattleColors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: CattleColors.mediumLightGray,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 16,
    gap: 10,
  },
  bulkSelectRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
  },
  bulkSelectTextWrap: {
    flex: 1,
    paddingRight: 8,
  },
  bulkSelectTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: CattleColors.primary,
  },
  bulkSelectHint: {
    fontSize: 15,
    color: CattleColors.darkGray,
    marginTop: 2,
    lineHeight: 20,
  },
  bulkWarningText: {
    fontSize: 15,
    color: CattleColors.error,
    marginBottom: 10,
    lineHeight: 20,
  },
  bulkCountText: {
    fontSize: 16,
    color: CattleColors.darkGray,
    paddingHorizontal: 4,
  },
  bulkDeleteButton: {
    borderRadius: 8,
  },
  bulkDeleteButtonContent: {
    minHeight: 48,
  },
  bulkDeleteButtonLabel: {
    fontSize: 16,
    fontWeight: "700",
  },
  lotCheckWrap: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "flex-start",
    marginRight: 4,
    paddingTop: 2,
  },
  filterCountText: {
    textAlign: "center",
    color: CattleColors.mediumGray,
    marginTop: 8,
    marginBottom: 16,
    fontSize: 13,
  },
  addButton: {
    backgroundColor: CattleColors.primary,
    borderRadius: 8,
  },
  addButtonContent: {
    paddingHorizontal: 4,
  },
  addButtonLabel: {
    fontSize: 13,
  },
  card: { marginBottom: 15, backgroundColor: CattleColors.white, ...CattleColors.cardShadow },
  cardSaving: {
    opacity: 0.55,
    borderWidth: 2,
    borderColor: CattleColors.primary || "#3b82f6",
    backgroundColor: "#E8F1FF",
  },
  cardSuccess: {
    borderWidth: 2,
    borderColor: CattleColors.success || "#22c55e",
    backgroundColor: "#E8F8EE",
  },
  snackbar: {
    backgroundColor: "#14532d",
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  userInfo: { flex: 1 },
  userName: { fontSize: 18, fontWeight: 'bold', color: CattleColors.primary, marginBottom: 4 },
  userEmail: { fontSize: 14, color: CattleColors.mediumGray, marginBottom: 8 },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap' },
  actionButtons: { flexDirection: 'column' },
  modal: {
    width: "100%",
    maxHeight: Dimensions.get("window").height * 0.85,
    backgroundColor: CattleColors.white,
    borderRadius: 12,
    paddingTop: 16,
    paddingHorizontal: 16,
    overflow: "hidden",
  },
  modalTitle: {
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  modalScrollView: {
    flexGrow: 0,
    maxHeight: Dimensions.get("window").height * 0.62,
  },
  modalScroll: {
    paddingBottom: 16,
  },
  modalAccordion: {
    backgroundColor: "#fff",
    borderRadius: 8,
    marginBottom: 10,
  },
  modalSectionLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: CattleColors.primary,
    marginTop: 4,
    marginBottom: 6,
  },
  modalSelectItem: {
    paddingVertical: 0,
    marginBottom: 2,
  },
  modalSwitchRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 10,
    gap: 8,
  },
  modalFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: CattleColors.mediumLightGray || "#E3E7E5",
    paddingTop: 12,
    paddingBottom: 12,
  },
  input: {
    marginBottom: 15,
    backgroundColor: CattleColors.white,
  },
  modalWrapper: {
    marginHorizontal: 16,
    alignSelf: "center",
    width: "92%",
    maxHeight: Dimensions.get("window").height * 0.9,
  },
  loadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.12)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
    elevation: 10,
  },
  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: CattleColors.neutral,
  },
  loadingText: {
    marginTop: 10,
    color: CattleColors.mediumGray,
    fontSize: 14,
  },
  paginationRow: {
    paddingHorizontal: 12,
    paddingVertical: 16,
    gap: 10,
  },
  paginationInfo: {
    textAlign: "center",
    color: CattleColors.mediumGray,
    fontSize: 13,
  },
  paginationButtons: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
  },
});
const reporte = {
  remate: "Prelance Primavera 2025",
  fecha: "30/10/2025",
  lugar: "Centro Ganadero Santa Cruz",
  lote: {
    numero: 12,
    tipo: "Toros Brahman",
    cantidad: 8,
    pesoPromedio: 450,
  },
  prelances: [
    { postor: "Ganadera El Sol", monto: 4500 },
    { postor: "Estancia La Palma", monto: 4700 },
    { postor: "Agropecuaria San José", monto: 5000 },
  ],
  ganador: "Agropecuaria San José",
  precioFinal: 5000,
};

const stylesCardRemate = StyleSheet.create({
  card: {
    borderRadius: 12,
    marginVertical: 8,
    padding: 6,
    elevation: 4,
    backgroundColor: "white",
  },

  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },

  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },

  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#333",
    flex: 1,
  },

  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginBottom: 10,
  },
  chipVivo: {
    backgroundColor: "#B91C1C",
  },
  chipPrelance: {
    backgroundColor: "#1F7A54",
  },
  chipFinalizado: {
    backgroundColor: "#4B5563",
  },
  chipEstado: {
    backgroundColor: "#8A6D3D",
  },

  sectionBox: {
    marginBottom: 10,
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#F7F7F7",
    borderWidth: 1,
    borderColor: "#E8E8E8",
  },
  sectionBoxHighlight: {
    marginBottom: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#F1F8F4",
    borderWidth: 1,
    borderColor: "#A5D6A7",
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.3,
    color: CattleColors.primary,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  help: {
    fontSize: 13,
    color: "#555",
    lineHeight: 18,
    marginBottom: 8,
  },
  modeBtn: {
    marginTop: 2,
  },

  subtitle: {
    fontSize: 13,
    color: "#666",
    marginBottom: 3,
  },

  finishButton: {
    marginTop: 4,
    borderRadius: 10,
    overflow: "visible",
  },

  finishButtonContent: {
    minHeight: 48,
    paddingHorizontal: 12,
    justifyContent: "center",
  },

  finishButtonLabel: {
    fontSize: 14,
    lineHeight: 22,
    includeFontPadding: true,
    paddingVertical: 2,
  },

  finalizadoChip: {
    alignSelf: "flex-start",
    backgroundColor: CattleColors.lightGray,
  },

  finalizadoChipText: {
    color: CattleColors.darkGray,
  },
});

