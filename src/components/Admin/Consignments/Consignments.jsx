import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box, Flex, Heading, Text, Button, Badge, HStack, SimpleGrid, Select, Input, Skeleton, Icon, IconButton,
  Table, Thead, Tbody, Tr, Th, Td, Tabs, TabList, Tab, TabPanels, TabPanel, Tooltip, useToast, useColorModeValue,
} from "@chakra-ui/react";
import { Plus, PackagePlus, Link2, Wallet, FileText, Undo2, Pencil, Check, X, Truck, AlertTriangle } from "lucide-react";
import { supabase } from "../../../api/supabase";
import { useAuth } from "../../AuthContext";
import SalesAssign from "./SalesAssign";
import {
  ACCENT, money, fmtDate, logInventory, SupplierModal, ReceiveModal, LinkModal, ReturnModal, PayModal, StatementModal,
} from "./ConsignmentModals";

/**
 * Consignaciones: armazones de proveedores que se pagan a medida que se venden.
 * Regla: se le debe al proveedor el COSTO de cada armazón cuando el cliente lo RETIRA.
 */
const Consignments = () => {
  const { user } = useAuth();
  const toast = useToast();
  const allowed = Number(user?.role_id) === 1 || (Array.isArray(user?.allowed_routes) && user.allowed_routes.includes("/consignments"));

  const [loading, setLoading] = useState(true);
  const [suppliers, setSuppliers] = useState([]);
  const [allInventory, setAllInventory] = useState([]);
  const [lines, setLines] = useState([]);
  const [payments, setPayments] = useState([]);
  const [movements, setMovements] = useState([]);
  const [branches, setBranches] = useState([]);
  const [reservedBySupplier, setReservedBySupplier] = useState({});
  const [reservedByItem, setReservedByItem] = useState({});
  const [patientsBySale, setPatientsBySale] = useState({});
  const [supplierFilter, setSupplierFilter] = useState("");
  const [tabIndex, setTabIndex] = useState(0);

  const [modal, setModal] = useState(null); // {type, ...datos}
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});

  const cardBg = useColorModeValue("white", "gray.800");
  const border = useColorModeValue("gray.200", "gray.700");
  const muted = useColorModeValue("gray.500", "gray.400");
  const rowHover = useColorModeValue("gray.50", "whiteAlpha.100");
  const inputBg = useColorModeValue("gray.50", "gray.700");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: sup }, { data: inv }, { data: br }] = await Promise.all([
        supabase.from("suppliers").select("*").order("name"),
        supabase.from("inventario").select("*").order("brand"),
        supabase.from("branchs").select("id, name"),
      ]);
      setSuppliers(sup || []);
      setAllInventory(inv || []);
      setBranches(br || []);

      // --- Sincronizar: cada armazón consignado RETIRADO por un cliente = una línea por pagar ---
      const consigned = (inv || []).filter((i) => i.supplier_id);
      const invById = Object.fromEntries(consigned.map((i) => [i.id, i]));
      const ids = consigned.map((i) => i.id);
      let salesOfConsigned = [];
      for (let i = 0; i < ids.length; i += 150) {
        const { data } = await supabase
          .from("sales")
          .select("id, inventario_id, is_completed, is_refund, pickup_completed_at, date, patients(pt_firstname, pt_lastname)")
          .in("inventario_id", ids.slice(i, i + 150));
        salesOfConsigned.push(...(data || []));
      }
      const valid = salesOfConsigned.filter((s) => !s.is_refund);
      const pickedUp = valid.filter((s) => s.is_completed);

      const { data: existing } = await supabase.from("consignment_lines").select("*");
      const existingBySale = Object.fromEntries((existing || []).map((l) => [l.sale_id, l]));

      const toInsert = pickedUp
        .filter((s) => !existingBySale[s.id])
        .map((s) => ({
          supplier_id: invById[s.inventario_id].supplier_id,
          inventario_id: s.inventario_id,
          sale_id: s.id,
          brand: invById[s.inventario_id].brand,
          unit_cost: Number(invById[s.inventario_id].cost_price) || 0,
          picked_up_at: s.pickup_completed_at || s.date,
        }));
      if (toInsert.length) await supabase.from("consignment_lines").insert(toInsert);

      // Retiros deshechos (o ventas reembolsadas) que aún no se pagaron: la deuda desaparece
      const pickedIds = new Set(pickedUp.map((s) => s.id));
      const stale = (existing || []).filter((l) => l.status === "pending" && !l.manual && !pickedIds.has(l.sale_id)).map((l) => l.id);
      if (stale.length) await supabase.from("consignment_lines").delete().in("id", stale);

      const [{ data: ln }, { data: pay }, { data: mov }] = await Promise.all([
        supabase.from("consignment_lines").select("*").order("picked_up_at", { ascending: false }),
        supabase.from("supplier_payments").select("*").order("paid_at", { ascending: false }),
        supabase.from("consignment_movements").select("*").order("created_at", { ascending: false }).limit(2000),
      ]);
      // Ventas marcadas a mano desde Retiros: solo cuentan cuando ya se retiró el producto
      const manualLines = (ln || []).filter((l) => l.manual && l.status !== "excluded");
      const manualSales = {};
      if (manualLines.length) {
        const { data: ms } = await supabase
          .from("sales")
          .select("id, is_completed, is_refund, pickup_completed_at, date, patients(pt_firstname, pt_lastname)")
          .in("id", manualLines.map((l) => l.sale_id));
        (ms || []).forEach((x) => { manualSales[x.id] = x; });
      }
      const waitingManual = {};
      const waitingManualItem = {};
      const visibleLines = [];
      (ln || []).forEach((l) => {
        if (l.status === "excluded") return;
        if (l.manual) {
          const sale = manualSales[l.sale_id];
          const active = sale && sale.is_completed && !sale.is_refund;
          if (!active && l.status === "pending") {
            waitingManual[l.supplier_id] = (waitingManual[l.supplier_id] || 0) + 1;
            waitingManualItem[l.inventario_id] = (waitingManualItem[l.inventario_id] || 0) + 1;
            return;
          }
          if (active) { visibleLines.push({ ...l, picked_up_at: sale.pickup_completed_at || sale.date || l.picked_up_at }); return; }
        }
        visibleLines.push(l);
      });
      setLines(visibleLines);
      setPayments(pay || []);
      setMovements(mov || []);

      // Vendidos pero todavía no retirados (deuda futura)
      const reserved = {};
      const reservedItem = { ...waitingManualItem };
      valid.filter((s) => !s.is_completed && existingBySale[s.id]?.status !== "excluded").forEach((s) => {
        const sid = invById[s.inventario_id]?.supplier_id;
        if (sid) { reserved[sid] = (reserved[sid] || 0) + 1; reservedItem[s.inventario_id] = (reservedItem[s.inventario_id] || 0) + 1; }
      });
      Object.entries(waitingManual).forEach(([sid, n]) => { reserved[sid] = (reserved[sid] || 0) + n; });
      setReservedBySupplier(reserved);
      setReservedByItem(reservedItem);

      const names = {};
      valid.forEach((s) => { names[s.id] = `${s.patients?.pt_firstname || ""} ${s.patients?.pt_lastname || ""}`.trim(); });
      Object.values(manualSales).forEach((x) => { names[x.id] = `${x.patients?.pt_firstname || ""} ${x.patients?.pt_lastname || ""}`.trim(); });
      setPatientsBySale(names);
    } catch (err) {
      console.error("Error cargando consignaciones:", err);
      toast({ title: "No se pudo cargar", description: "¿Ya ejecutaste sql/consignments.sql en Supabase?", status: "error", duration: 6000, isClosable: true });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { if (allowed) load(); }, [allowed, load]);

  const consignedItems = useMemo(() => allInventory.filter((i) => i.supplier_id), [allInventory]);
  const supplierName = (id) => suppliers.find((s) => s.id === id)?.name || "—";
  const branchName = (id) => branches.find((b) => String(b.id) === String(id))?.name || "—";

  const summary = useMemo(() => suppliers.map((s) => {
    const items = consignedItems.filter((i) => i.supplier_id === s.id);
    const myLines = lines.filter((l) => l.supplier_id === s.id);
    const pending = myLines.filter((l) => l.status === "pending");
    return {
      ...s,
      stock: items.reduce((t, i) => t + (Number(i.quantity) || 0), 0),
      soldPicked: myLines.length,
      reserved: reservedBySupplier[s.id] || 0,
      pendingAmount: pending.reduce((t, l) => t + Number(l.unit_cost), 0),
      pendingCount: pending.length,
      paidAmount: payments.filter((p) => p.supplier_id === s.id).reduce((t, p) => t + Number(p.amount), 0),
    };
  }), [suppliers, consignedItems, lines, payments, reservedBySupplier]);

  const totals = useMemo(() => ({
    pending: summary.reduce((t, s) => t + s.pendingAmount, 0),
    paid: summary.reduce((t, s) => t + s.paidAmount, 0),
    stock: summary.reduce((t, s) => t + s.stock, 0),
    noCost: consignedItems.filter((i) => i.cost_price === null || i.cost_price === undefined).length,
  }), [summary, consignedItems]);

  const byFilter = (sid) => !supplierFilter || String(sid) === String(supplierFilter);
  const pendingLines = lines.filter((l) => l.status === "pending" && byFilter(l.supplier_id));
  const items = consignedItems.filter((i) => byFilter(i.supplier_id));

  const startEdit = (i) => { setEditingId(i.id); setEditData({ cost_price: i.cost_price ?? "", price: i.price ?? "", quantity: i.quantity ?? 0 }); };
  const saveEdit = async (i) => {
    const qty = Math.max(0, Math.floor(Number(editData.quantity) || 0));
    const upd = { cost_price: Number(editData.cost_price) || 0, price: Number(editData.price) || 0, quantity: qty };
    const { error } = await supabase.from("inventario").update(upd).eq("id", i.id);
    if (error) return toast({ title: "No se pudo guardar", description: error.message, status: "error" });
    if (qty !== Number(i.quantity)) await logInventory(user, "editado", i, { ...i, ...upd }, i.brand, branchName(i.branchs_id));
    toast({ title: "Actualizado", description: "El stock queda como lo escribiste. El nuevo costo aplica a los próximos retiros; los ya retirados conservan el costo con el que se registraron.", status: "success", duration: 5000, isClosable: true });
    setEditingId(null); load();
  };

  if (!allowed) return <Box p={8}><Text>Este módulo es solo para administradores.</Text></Box>;

  const close = () => setModal(null);
  const payFor = modal?.type === "pay" ? suppliers.find((s) => s.id === modal.supplierId) : null;

  return (
    <Box p={{ base: 4, md: 8 }} maxW="1200px" mx="auto">
      <Box h="4px" borderRadius="full" bgGradient="linear(to-r, #00A88E, #2DD4BF, #00A88E)" mb={6} />
      <Flex justify="space-between" align={{ base: "start", md: "center" }} direction={{ base: "column", md: "row" }} gap={3} mb={6}>
        <HStack spacing={3}>
          <Flex boxSize="44px" borderRadius="14px" bgGradient="linear(to-br, #00A88E, #00786A)" color="white" align="center" justify="center"><Icon as={Truck} boxSize="20px" /></Flex>
          <Box><Heading size="lg">Consignaciones</Heading><Text fontSize="xs" color={muted}>Armazones de proveedores que pagas a medida que se retiran.</Text></Box>
        </HStack>
        <HStack flexWrap="wrap">
          <Button size="sm" variant="outline" borderRadius="full" leftIcon={<Plus size={14} />} onClick={() => setModal({ type: "supplier" })}>Proveedor</Button>
          <Button size="sm" variant="outline" borderRadius="full" leftIcon={<Link2 size={14} />} onClick={() => setModal({ type: "link" })}>Vincular existente</Button>
          <Button size="sm" bg={ACCENT} color="white" _hover={{ bg: "#00967f" }} borderRadius="full" leftIcon={<PackagePlus size={14} />} onClick={() => setModal({ type: "receive" })}>Recibir mercadería</Button>
        </HStack>
      </Flex>

      <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4} mb={4}>
        {[
          { l: "Por pagar a proveedores", v: money(totals.pending), c: totals.pending > 0 ? "#DD6B20" : "#718096" },
          { l: "Pagado en total", v: money(totals.paid), c: ACCENT },
          { l: "Armazones consignados en tienda", v: totals.stock, c: "#3182CE" },
          { l: "Proveedores", v: suppliers.filter((s) => s.active).length, c: "#805AD5" },
        ].map((k) => (
          <Box key={k.l} bg={cardBg} border="1px solid" borderColor={border} borderRadius="20px" p={4}>
            <Text fontSize="xs" color={muted}>{k.l}</Text>
            <Skeleton isLoaded={!loading} mt={1}><Text fontSize={{ base: "xl", md: "2xl" }} fontWeight="extrabold" color={k.c}>{k.v}</Text></Skeleton>
          </Box>
        ))}
      </SimpleGrid>

      {totals.noCost > 0 && (
        <HStack p={3} borderRadius="12px" bg="orange.50" border="1px solid" borderColor="orange.200" mb={4}>
          <Icon as={AlertTriangle} color="orange.500" boxSize="16px" />
          <Text fontSize="xs" color="orange.700">{totals.noCost} armazón(es) consignado(s) sin costo definido: no se sabrá cuánto pagar. Complétalo en la pestaña Stock.</Text>
        </HStack>
      )}

      <Flex justify="space-between" align="center" mb={3} gap={3} wrap="wrap">
        <Tabs index={tabIndex} onChange={setTabIndex} variant="soft-rounded" colorScheme="teal" size="sm">
          <TabList flexWrap="wrap" gap={1}><Tab>Resumen</Tab><Tab>Stock</Tab><Tab>Por pagar</Tab><Tab>Pagos</Tab><Tab>Movimientos</Tab><Tab>Ventas</Tab></TabList>
        </Tabs>
        {tabIndex > 0 && tabIndex < 5 && (
          <Select maxW="220px" size="sm" borderRadius="full" placeholder="Todos los proveedores" value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)}>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        )}
      </Flex>

      <Box bg={cardBg} border="1px solid" borderColor={border} borderRadius="24px" overflow="hidden">
        <Box h="4px" bg={ACCENT} />
        <Box overflowX="auto">
          {loading ? <Skeleton h="200px" /> : (
            <>
              {tabIndex === 0 && (
                <Table size="sm">
                  <Thead><Tr><Th>Proveedor</Th><Th isNumeric>En tienda</Th><Th isNumeric>Retirados</Th><Th isNumeric>Vendidos sin retirar</Th><Th isNumeric>Por pagar</Th><Th isNumeric>Pagado</Th><Th></Th></Tr></Thead>
                  <Tbody>
                    {summary.length === 0 ? <Tr><Td colSpan={7} textAlign="center" py={10} color={muted}>Aún no hay proveedores. Crea el primero con el botón “Proveedor”.</Td></Tr> : summary.map((s) => (
                      <Tr key={s.id} _hover={{ bg: rowHover }} opacity={s.active ? 1 : 0.55}>
                        <Td><Text fontWeight="semibold" fontSize="sm">{s.name}</Text><Text fontSize="xs" color={muted}>{[s.contact, s.phone].filter(Boolean).join(" · ")}</Text></Td>
                        <Td isNumeric>{s.stock}</Td>
                        <Td isNumeric>{s.soldPicked}</Td>
                        <Td isNumeric>{s.reserved}</Td>
                        <Td isNumeric><Text fontWeight="bold" color={s.pendingAmount > 0 ? "orange.400" : undefined}>{money(s.pendingAmount)}</Text><Text fontSize="10px" color={muted}>{s.pendingCount} armazón(es)</Text></Td>
                        <Td isNumeric>{money(s.paidAmount)}</Td>
                        <Td><HStack justify="flex-end" spacing={1}>
                          <Button size="xs" bg={ACCENT} color="white" _hover={{ bg: "#00967f" }} borderRadius="full" leftIcon={<Wallet size={12} />} isDisabled={s.pendingCount === 0} onClick={() => setModal({ type: "pay", supplierId: s.id })}>Pagar</Button>
                          <Tooltip label="Estado de cuenta"><IconButton size="xs" variant="ghost" aria-label="Estado de cuenta" icon={<FileText size={14} />} onClick={() => setModal({ type: "statement", supplierId: s.id })} /></Tooltip>
                          <Tooltip label="Editar proveedor"><IconButton size="xs" variant="ghost" aria-label="Editar" icon={<Pencil size={14} />} onClick={() => setModal({ type: "supplier", supplier: s })} /></Tooltip>
                        </HStack></Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              )}

              {tabIndex === 1 && (
                <Table size="sm">
                  <Thead><Tr><Th>Armazón</Th><Th>Proveedor</Th><Th>Sucursal</Th><Th isNumeric>Stock</Th><Th isNumeric>Costo</Th><Th isNumeric>Venta</Th><Th></Th></Tr></Thead>
                  <Tbody>
                    {items.length === 0 ? <Tr><Td colSpan={7} textAlign="center" py={10} color={muted}>No hay armazones consignados. Usa “Recibir mercadería” o “Vincular existente”.</Td></Tr> : items.map((i) => (
                      <Tr key={i.id} _hover={{ bg: rowHover }}>
                        <Td fontWeight="semibold">{i.brand}</Td>
                        <Td>{supplierName(i.supplier_id)}</Td>
                        <Td>{branchName(i.branchs_id)}</Td>
                        <Td isNumeric>{editingId === i.id ? <Input size="xs" type="number" w="70px" bg={inputBg} value={editData.quantity} onChange={(e) => setEditData({ ...editData, quantity: e.target.value })} /> : <Badge colorScheme={Number(i.quantity) <= 0 ? "red" : "gray"} borderRadius="full">{i.quantity}</Badge>}</Td>
                        <Td isNumeric>{editingId === i.id ? <Input size="xs" type="number" w="80px" bg={inputBg} value={editData.cost_price} onChange={(e) => setEditData({ ...editData, cost_price: e.target.value })} /> : (i.cost_price == null ? <Badge colorScheme="orange">Sin costo</Badge> : money(i.cost_price))}</Td>
                        <Td isNumeric>{editingId === i.id ? <Input size="xs" type="number" w="80px" bg={inputBg} value={editData.price} onChange={(e) => setEditData({ ...editData, price: e.target.value })} /> : money(i.price)}</Td>
                        <Td><HStack justify="flex-end" spacing={1}>
                          {editingId === i.id ? (<>
                            <IconButton size="xs" variant="ghost" colorScheme="teal" aria-label="Guardar" icon={<Check size={14} />} onClick={() => saveEdit(i)} />
                            <IconButton size="xs" variant="ghost" aria-label="Cancelar" icon={<X size={14} />} onClick={() => setEditingId(null)} />
                          </>) : (<>
                            <Tooltip label="Editar stock, costo y precio"><IconButton size="xs" variant="ghost" aria-label="Editar" icon={<Pencil size={14} />} onClick={() => startEdit(i)} /></Tooltip>
                            <Tooltip label="Devolver al proveedor"><IconButton size="xs" variant="ghost" aria-label="Devolver" icon={<Undo2 size={14} />} isDisabled={Number(i.quantity) <= 0} onClick={() => setModal({ type: "return", item: i })} /></Tooltip>
                          </>)}
                        </HStack></Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              )}

              {tabIndex === 2 && (
                <Table size="sm">
                  <Thead><Tr><Th>Retirado</Th><Th>Proveedor</Th><Th>Armazón</Th><Th>Cliente</Th><Th isNumeric>Se debe</Th></Tr></Thead>
                  <Tbody>
                    {pendingLines.length === 0 ? <Tr><Td colSpan={5} textAlign="center" py={10} color={muted}>🎉 No debes nada por ahora.</Td></Tr> : pendingLines.map((l) => (
                      <Tr key={l.id} _hover={{ bg: rowHover }}>
                        <Td>{fmtDate(l.picked_up_at)}</Td><Td>{supplierName(l.supplier_id)}</Td><Td>{l.brand}</Td>
                        <Td>{patientsBySale[l.sale_id] || `Venta #${l.sale_id}`}</Td>
                        <Td isNumeric fontWeight="bold">{Number(l.unit_cost) > 0 ? money(l.unit_cost) : <Badge colorScheme="orange">Sin costo</Badge>}</Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              )}

              {tabIndex === 3 && (
                <Table size="sm">
                  <Thead><Tr><Th>Fecha</Th><Th>Proveedor</Th><Th>Método</Th><Th>Nota</Th><Th>Registró</Th><Th isNumeric>Monto</Th></Tr></Thead>
                  <Tbody>
                    {payments.filter((p) => byFilter(p.supplier_id)).length === 0 ? <Tr><Td colSpan={6} textAlign="center" py={10} color={muted}>Aún no has registrado pagos.</Td></Tr> : payments.filter((p) => byFilter(p.supplier_id)).map((p) => (
                      <Tr key={p.id} _hover={{ bg: rowHover }}>
                        <Td>{fmtDate(`${p.paid_at}T12:00:00`)}</Td><Td>{supplierName(p.supplier_id)}</Td><Td textTransform="capitalize">{p.method || "—"}</Td><Td>{p.note || "—"}</Td><Td>{p.registered_by || "—"}</Td>
                        <Td isNumeric fontWeight="bold" color={ACCENT}>{money(p.amount)}</Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              )}

              {tabIndex === 5 && <SalesAssign onChanged={load} />}

              {tabIndex === 4 && (
                <Table size="sm">
                  <Thead><Tr><Th>Fecha</Th><Th>Tipo</Th><Th>Proveedor</Th><Th>Armazón</Th><Th isNumeric>Cant.</Th><Th>Nota</Th><Th>Registró</Th></Tr></Thead>
                  <Tbody>
                    {movements.filter((m) => byFilter(m.supplier_id)).length === 0 ? <Tr><Td colSpan={7} textAlign="center" py={10} color={muted}>Sin movimientos todavía.</Td></Tr> : movements.filter((m) => byFilter(m.supplier_id)).map((m) => (
                      <Tr key={m.id} _hover={{ bg: rowHover }}>
                        <Td>{fmtDate(m.created_at)}</Td>
                        <Td><Badge colorScheme={m.type === "recepcion" ? "green" : "purple"} borderRadius="full">{m.type === "recepcion" ? "Recepción" : "Devolución"}</Badge></Td>
                        <Td>{supplierName(m.supplier_id)}</Td><Td>{m.brand}</Td><Td isNumeric>{m.quantity}</Td><Td>{m.note || "—"}</Td><Td>{m.user_name || "—"}</Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              )}
            </>
          )}
        </Box>
      </Box>

      <SupplierModal isOpen={modal?.type === "supplier"} onClose={close} supplier={modal?.supplier} onSaved={load} />
      <ReceiveModal isOpen={modal?.type === "receive"} onClose={close} suppliers={suppliers} items={consignedItems} branches={branches} defaultSupplierId={supplierFilter} onSaved={load} />
      <LinkModal isOpen={modal?.type === "link"} onClose={close} suppliers={suppliers} allInventory={allInventory} defaultSupplierId={supplierFilter} onSaved={load} />
      <ReturnModal isOpen={modal?.type === "return"} onClose={close} item={modal?.item} supplierName={supplierName(modal?.item?.supplier_id)} branches={branches} onSaved={load} />
      <PayModal isOpen={modal?.type === "pay"} onClose={close} supplier={payFor} pendingLines={lines.filter((l) => l.status === "pending" && l.supplier_id === modal?.supplierId)} patientsBySale={patientsBySale} onSaved={load} />
      <StatementModal isOpen={modal?.type === "statement"} onClose={close} supplier={suppliers.find((s) => s.id === modal?.supplierId)} lines={lines} payments={payments} patientsBySale={patientsBySale} items={consignedItems} movements={movements} reservedByItem={reservedByItem} />
    </Box>
  );
};

export default Consignments;
