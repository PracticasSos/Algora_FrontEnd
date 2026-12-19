import { useEffect, useMemo, useState } from "react";
import {
  Modal, ModalOverlay, ModalContent, ModalHeader, ModalCloseButton, ModalBody, ModalFooter,
  Button, Input, Select, Textarea, FormControl, FormLabel, VStack, HStack, SimpleGrid, Text, Box, Checkbox,
  Table, Thead, Tbody, Tr, Th, Td, Badge, useToast, useColorModeValue,
} from "@chakra-ui/react";
import { Download } from "lucide-react";
import { supabase } from "../../../api/supabase";
import { useAuth } from "../../AuthContext";
import { generateStatementPDF } from "./statementPdf";

export const ACCENT = "#00A88E";
export const money = (v) => `$${(Number(v) || 0).toLocaleString("es-EC", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("es-EC", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const userLabel = (u) => `${u?.firstname || ""} ${u?.lastname || ""}`.trim() || u?.email || "Desconocido";

const Shell = ({ isOpen, onClose, title, children, footer, size = "lg" }) => (
  <Modal isOpen={isOpen} onClose={onClose} isCentered size={size} scrollBehavior="inside">
    <ModalOverlay backdropFilter="blur(2px)" />
    <ModalContent borderRadius="20px" overflow="hidden">
      <Box h="4px" bg={ACCENT} />
      <ModalHeader fontSize="md">{title}</ModalHeader>
      <ModalCloseButton />
      <ModalBody>{children}</ModalBody>
      <ModalFooter gap={2}>{footer}</ModalFooter>
    </ModalContent>
  </Modal>
);

const PrimaryBtn = (props) => <Button size="sm" bg={ACCENT} color="white" _hover={{ bg: "#00967f" }} borderRadius="10px" {...props} />;

// Registro de movimientos de inventario (mismo formato que Armazones.jsx)
export const logInventory = async (user, action, oldData, newData, brand, branchName) => {
  await supabase.from("inventory_movements").insert([{
    inventario_id: newData?.id || oldData?.id || null,
    brand: brand || "—",
    branch_name: branchName || "—",
    action,
    old_data: oldData || null,
    new_data: newData || null,
    user_id: user?.id || null,
    user_name: userLabel(user),
  }]);
};

/* ---------------- Proveedor ---------------- */
export const SupplierModal = ({ isOpen, onClose, supplier, onSaved }) => {
  const toast = useToast();
  const [f, setF] = useState({ name: "", contact: "", phone: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const bg = useColorModeValue("gray.50", "gray.700");
  useEffect(() => { if (isOpen) setF({ name: supplier?.name || "", contact: supplier?.contact || "", phone: supplier?.phone || "", notes: supplier?.notes || "" }); }, [isOpen, supplier]);
  const save = async () => {
    if (!f.name.trim()) return toast({ title: "Escribe el nombre del proveedor", status: "warning", duration: 3000 });
    setSaving(true);
    const payload = { name: f.name.trim(), contact: f.contact.trim() || null, phone: f.phone.trim() || null, notes: f.notes.trim() || null };
    const { error } = supplier
      ? await supabase.from("suppliers").update(payload).eq("id", supplier.id)
      : await supabase.from("suppliers").insert([payload]);
    setSaving(false);
    if (error) return toast({ title: "No se pudo guardar", description: error.message, status: "error" });
    toast({ title: supplier ? "Proveedor actualizado" : "Proveedor creado", status: "success", duration: 2500 });
    onSaved(); onClose();
  };
  return (
    <Shell isOpen={isOpen} onClose={onClose} size="md" title={supplier ? "Editar proveedor" : "Nuevo proveedor"}
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>Cancelar</Button><PrimaryBtn onClick={save} isLoading={saving}>Guardar</PrimaryBtn></>}>
      <VStack spacing={3} align="stretch">
        <FormControl isRequired><FormLabel fontSize="xs">Nombre / marca</FormLabel><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} bg={bg} borderRadius="10px" placeholder="Ej: Venetti" /></FormControl>
        <SimpleGrid columns={2} spacing={3}>
          <FormControl><FormLabel fontSize="xs">Contacto</FormLabel><Input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} bg={bg} borderRadius="10px" /></FormControl>
          <FormControl><FormLabel fontSize="xs">Teléfono</FormLabel><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} bg={bg} borderRadius="10px" /></FormControl>
        </SimpleGrid>
        <FormControl><FormLabel fontSize="xs">Notas (condiciones del acuerdo, fechas de pago…)</FormLabel><Textarea rows={3} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} bg={bg} borderRadius="10px" /></FormControl>
      </VStack>
    </Shell>
  );
};

/* ---------------- Recibir mercadería ---------------- */
export const ReceiveModal = ({ isOpen, onClose, suppliers, items, branches, defaultSupplierId, onSaved }) => {
  const { user } = useAuth();
  const toast = useToast();
  const [supplierId, setSupplierId] = useState("");
  const [existingId, setExistingId] = useState("");
  const [brand, setBrand] = useState("");
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [price, setPrice] = useState("");
  const [branchId, setBranchId] = useState("");
  const [saving, setSaving] = useState(false);
  const bg = useColorModeValue("gray.50", "gray.700");

  useEffect(() => {
    if (isOpen) { setSupplierId(defaultSupplierId ? String(defaultSupplierId) : ""); setExistingId(""); setBrand(""); setQty(""); setCost(""); setPrice(""); setBranchId(user?.branch_id ? String(user.branch_id) : ""); }
  }, [isOpen, defaultSupplierId, user?.branch_id]);

  const supplierItems = useMemo(() => items.filter((i) => String(i.supplier_id) === String(supplierId)), [items, supplierId]);
  const branchName = (id) => branches.find((b) => String(b.id) === String(id))?.name || "—";

  const save = async () => {
    const q = Number(qty);
    if (!supplierId) return toast({ title: "Elige el proveedor", status: "warning", duration: 3000 });
    if (!(q > 0)) return toast({ title: "Cantidad inválida", status: "warning", duration: 3000 });
    setSaving(true);
    try {
      let inv; let unitCost;
      if (existingId) {
        const cur = items.find((i) => String(i.id) === String(existingId));
        const newQty = (Number(cur.quantity) || 0) + q;
        unitCost = cost !== "" ? Number(cost) : Number(cur.cost_price) || 0;
        const upd = { quantity: newQty, ...(cost !== "" ? { cost_price: Number(cost) } : {}) };
        const { error } = await supabase.from("inventario").update(upd).eq("id", cur.id);
        if (error) throw error;
        inv = { ...cur, ...upd };
        await logInventory(user, "editado", cur, inv, cur.brand, branchName(cur.branchs_id));
      } else {
        if (!brand.trim()) throw new Error("Escribe la marca / modelo");
        if (!(Number(price) > 0)) throw new Error("Escribe el precio de venta");
        if (cost === "" || Number(cost) < 0) throw new Error("Escribe el costo que le pagas al proveedor");
        if (!branchId) throw new Error("Elige la sucursal");
        unitCost = Number(cost);
        const { data, error } = await supabase.from("inventario").insert([{
          brand: brand.trim(), price: Number(price), quantity: q, branchs_id: Number(branchId),
          category: "armazon", supplier_id: Number(supplierId), cost_price: unitCost,
        }]).select().single();
        if (error) throw error;
        inv = data;
        await logInventory(user, "creado", null, data, data.brand, branchName(data.branchs_id));
      }
      const { error: mErr } = await supabase.from("consignment_movements").insert([{
        supplier_id: Number(supplierId), inventario_id: inv.id, brand: inv.brand, type: "recepcion",
        quantity: q, unit_cost: unitCost, user_name: userLabel(user),
      }]);
      if (mErr) throw mErr;
      toast({ title: "Mercadería recibida", description: `${q} × ${inv.brand}`, status: "success", duration: 3000 });
      onSaved(); onClose();
    } catch (err) {
      toast({ title: "No se pudo guardar", description: err.message, status: "error" });
    } finally { setSaving(false); }
  };

  return (
    <Shell isOpen={isOpen} onClose={onClose} title="Recibir mercadería en consignación"
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>Cancelar</Button><PrimaryBtn onClick={save} isLoading={saving}>Recibir</PrimaryBtn></>}>
      <VStack spacing={3} align="stretch">
        <FormControl isRequired><FormLabel fontSize="xs">Proveedor</FormLabel>
          <Select placeholder="Selecciona" value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setExistingId(""); }} bg={bg} borderRadius="10px">
            {suppliers.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </FormControl>
        {supplierItems.length > 0 && (
          <FormControl><FormLabel fontSize="xs">¿Es un modelo que ya tienes de este proveedor? (suma stock)</FormLabel>
            <Select placeholder="No, es un modelo nuevo" value={existingId} onChange={(e) => setExistingId(e.target.value)} bg={bg} borderRadius="10px">
              {supplierItems.map((i) => <option key={i.id} value={i.id}>{i.brand} · {branchName(i.branchs_id)} (stock {i.quantity})</option>)}
            </Select>
          </FormControl>
        )}
        {!existingId && (
          <>
            <FormControl isRequired><FormLabel fontSize="xs">Marca / modelo</FormLabel><Input value={brand} onChange={(e) => setBrand(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
            <SimpleGrid columns={2} spacing={3}>
              <FormControl isRequired><FormLabel fontSize="xs">Precio de venta ($)</FormLabel><Input type="number" value={price} onChange={(e) => setPrice(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
              <FormControl isRequired><FormLabel fontSize="xs">Sucursal</FormLabel>
                <Select placeholder="Selecciona" value={branchId} onChange={(e) => setBranchId(e.target.value)} bg={bg} borderRadius="10px">
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </FormControl>
            </SimpleGrid>
          </>
        )}
        <SimpleGrid columns={2} spacing={3}>
          <FormControl isRequired><FormLabel fontSize="xs">Cantidad recibida</FormLabel><Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
          <FormControl isRequired={!existingId}><FormLabel fontSize="xs">Costo al proveedor ($ c/u)</FormLabel><Input type="number" value={cost} onChange={(e) => setCost(e.target.value)} placeholder={existingId ? "Dejar vacío = mismo costo" : ""} bg={bg} borderRadius="10px" /></FormControl>
        </SimpleGrid>
        <Text fontSize="xs" color="gray.500">El armazón entra al inventario normal y queda marcado como consignado. Solo se le debe al proveedor cuando el cliente lo retira.</Text>
      </VStack>
    </Shell>
  );
};

/* ---------------- Vincular armazón que ya existe ---------------- */
export const LinkModal = ({ isOpen, onClose, suppliers, allInventory, defaultSupplierId, onSaved }) => {
  const { user } = useAuth();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [itemId, setItemId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [cost, setCost] = useState("");
  const [saving, setSaving] = useState(false);
  const bg = useColorModeValue("gray.50", "gray.700");
  useEffect(() => { if (isOpen) { setSearch(""); setItemId(""); setCost(""); setSupplierId(defaultSupplierId ? String(defaultSupplierId) : ""); } }, [isOpen, defaultSupplierId]);

  const options = useMemo(
    () => allInventory.filter((i) => !i.supplier_id && (i.brand || "").toLowerCase().includes(search.toLowerCase())).slice(0, 50),
    [allInventory, search]
  );
  const save = async () => {
    if (!itemId || !supplierId) return toast({ title: "Elige el armazón y el proveedor", status: "warning", duration: 3000 });
    if (cost === "" || Number(cost) < 0) return toast({ title: "Escribe el costo al proveedor", status: "warning", duration: 3000 });
    const item = allInventory.find((i) => String(i.id) === String(itemId));
    setSaving(true);
    const { error } = await supabase.from("inventario").update({ supplier_id: Number(supplierId), cost_price: Number(cost) }).eq("id", item.id);
    if (!error) {
      await supabase.from("consignment_movements").insert([{
        supplier_id: Number(supplierId), inventario_id: item.id, brand: item.brand, type: "recepcion",
        quantity: Number(item.quantity) || 0, unit_cost: Number(cost), note: "Vinculado desde inventario existente", user_name: userLabel(user),
      }]);
    }
    setSaving(false);
    if (error) return toast({ title: "No se pudo vincular", description: error.message, status: "error" });
    toast({ title: "Armazón vinculado al proveedor", status: "success", duration: 3000 });
    onSaved(); onClose();
  };
  return (
    <Shell isOpen={isOpen} onClose={onClose} title="Vincular un armazón que ya está en inventario"
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>Cancelar</Button><PrimaryBtn onClick={save} isLoading={saving}>Vincular</PrimaryBtn></>}>
      <VStack spacing={3} align="stretch">
        <FormControl><FormLabel fontSize="xs">Buscar armazón</FormLabel><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Marca o modelo…" bg={bg} borderRadius="10px" /></FormControl>
        <Select size="sm" placeholder={options.length ? "Selecciona el armazón" : "No hay armazones sin proveedor"} value={itemId} onChange={(e) => setItemId(e.target.value)} bg={bg} borderRadius="10px">
          {options.map((i) => <option key={i.id} value={i.id}>{i.brand} · stock {i.quantity} · {money(i.price)}</option>)}
        </Select>
        <SimpleGrid columns={2} spacing={3}>
          <FormControl isRequired><FormLabel fontSize="xs">Proveedor</FormLabel>
            <Select placeholder="Selecciona" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} bg={bg} borderRadius="10px">
              {suppliers.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </FormControl>
          <FormControl isRequired><FormLabel fontSize="xs">Costo al proveedor ($ c/u)</FormLabel><Input type="number" value={cost} onChange={(e) => setCost(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
        </SimpleGrid>
        <Text fontSize="xs" color="gray.500">Solo cuentan como deuda las ventas que se retiren a partir de ahora (y las ya retiradas se detectan al abrir el módulo).</Text>
      </VStack>
    </Shell>
  );
};

/* ---------------- Devolver no vendidos ---------------- */
export const ReturnModal = ({ isOpen, onClose, item, supplierName, branches, onSaved }) => {
  const { user } = useAuth();
  const toast = useToast();
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const bg = useColorModeValue("gray.50", "gray.700");
  useEffect(() => { if (isOpen) { setQty(""); setNote(""); } }, [isOpen]);
  const save = async () => {
    const q = Number(qty);
    const stock = Number(item?.quantity) || 0;
    if (!(q > 0) || q > stock) return toast({ title: "Cantidad inválida", description: `Tienes ${stock} en stock.`, status: "warning", duration: 3500 });
    setSaving(true);
    const newItem = { ...item, quantity: stock - q };
    const { error } = await supabase.from("inventario").update({ quantity: stock - q }).eq("id", item.id);
    if (!error) {
      await supabase.from("consignment_movements").insert([{
        supplier_id: item.supplier_id, inventario_id: item.id, brand: item.brand, type: "devolucion",
        quantity: q, unit_cost: item.cost_price, note: note.trim() || null, user_name: userLabel(user),
      }]);
      await logInventory(user, "editado", item, newItem, item.brand, branches.find((b) => String(b.id) === String(item.branchs_id))?.name);
    }
    setSaving(false);
    if (error) return toast({ title: "No se pudo registrar", description: error.message, status: "error" });
    toast({ title: "Devolución registrada", description: `${q} × ${item.brand} a ${supplierName}`, status: "success", duration: 3000 });
    onSaved(); onClose();
  };
  return (
    <Shell isOpen={isOpen} onClose={onClose} size="md" title={`Devolver a ${supplierName || "proveedor"}`}
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>Cancelar</Button><PrimaryBtn onClick={save} isLoading={saving}>Registrar devolución</PrimaryBtn></>}>
      <VStack spacing={3} align="stretch">
        <Box p={3} bg={bg} borderRadius="12px"><Text fontWeight="semibold" fontSize="sm">{item?.brand}</Text><Text fontSize="xs" color="gray.500">En stock: {item?.quantity}</Text></Box>
        <FormControl isRequired><FormLabel fontSize="xs">¿Cuántos devuelves?</FormLabel><Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
        <FormControl><FormLabel fontSize="xs">Nota (opcional)</FormLabel><Input value={note} onChange={(e) => setNote(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
        <Text fontSize="xs" color="gray.500">Se descuentan del inventario y queda registrado en el historial.</Text>
      </VStack>
    </Shell>
  );
};

/* ---------------- Pagar al proveedor ---------------- */
export const PayModal = ({ isOpen, onClose, supplier, pendingLines, patientsBySale, onSaved }) => {
  const { user } = useAuth();
  const toast = useToast();
  const [selected, setSelected] = useState([]);
  const [method, setMethod] = useState("transferencia");
  const [paidAt, setPaidAt] = useState(todayStr());
  const [note, setNote] = useState("");
  const [asEgreso, setAsEgreso] = useState(false);
  const [saving, setSaving] = useState(false);
  const bg = useColorModeValue("gray.50", "gray.700");
  useEffect(() => { if (isOpen) { setSelected(pendingLines.map((l) => l.id)); setMethod("transferencia"); setPaidAt(todayStr()); setNote(""); setAsEgreso(false); } }, [isOpen, pendingLines]);

  const total = pendingLines.filter((l) => selected.includes(l.id)).reduce((s, l) => s + Number(l.unit_cost), 0);
  const toggle = (id) => setSelected((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const save = async () => {
    if (selected.length === 0 || !(total > 0)) return toast({ title: "Selecciona al menos un armazón con costo", status: "warning", duration: 3000 });
    setSaving(true);
    try {
      const { data: pay, error } = await supabase.from("supplier_payments").insert([{
        supplier_id: supplier.id, amount: total, paid_at: paidAt, method, note: note.trim() || null, registered_by: userLabel(user),
      }]).select().single();
      if (error) throw error;
      const { error: lErr } = await supabase.from("consignment_lines").update({ status: "paid", payment_id: pay.id }).in("id", selected);
      if (lErr) throw lErr;
      if (asEgreso) {
        if (!user?.branch_id) toast({ title: "No se registró el egreso", description: "Tu usuario no tiene sucursal asignada.", status: "warning" });
        else {
          const { error: eErr } = await supabase.from("egresos").insert({
            value: total, payment_in: method, specification: `Pago a proveedor ${supplier.name} (consignación)`,
            user_id: user.id, branchs_id: user.branch_id, date: paidAt,
          });
          if (eErr) toast({ title: "Pago guardado, pero el egreso falló", description: eErr.message, status: "warning" });
        }
      }
      toast({ title: "Pago registrado", description: `${money(total)} a ${supplier.name}`, status: "success", duration: 3500 });
      onSaved(); onClose();
    } catch (err) {
      toast({ title: "No se pudo registrar el pago", description: err.message, status: "error" });
    } finally { setSaving(false); }
  };

  return (
    <Shell isOpen={isOpen} onClose={onClose} size="xl" title={`Pagar a ${supplier?.name || ""}`}
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>Cancelar</Button><PrimaryBtn onClick={save} isLoading={saving}>Registrar pago de {money(total)}</PrimaryBtn></>}>
      <Text fontSize="xs" color="gray.500" mb={2}>Marca los armazones que estás pagando. Pueden ser todos o solo algunos.</Text>
      <Box border="1px solid" borderColor="gray.200" borderRadius="14px" overflow="hidden" mb={4} maxH="260px" overflowY="auto">
        <Table size="sm">
          <Thead><Tr><Th w="30px"><Checkbox isChecked={selected.length === pendingLines.length && pendingLines.length > 0} onChange={(e) => setSelected(e.target.checked ? pendingLines.map((l) => l.id) : [])} /></Th><Th>Armazón</Th><Th>Cliente</Th><Th>Retirado</Th><Th isNumeric>Costo</Th></Tr></Thead>
          <Tbody>
            {pendingLines.map((l) => (
              <Tr key={l.id}>
                <Td><Checkbox isChecked={selected.includes(l.id)} onChange={() => toggle(l.id)} /></Td>
                <Td>{l.brand || "—"}</Td>
                <Td>{patientsBySale[l.sale_id] || `Venta #${l.sale_id}`}</Td>
                <Td>{fmtDate(l.picked_up_at)}</Td>
                <Td isNumeric>{money(l.unit_cost)}</Td>
              </Tr>
            ))}
          </Tbody>
        </Table>
      </Box>
      <SimpleGrid columns={{ base: 1, sm: 2 }} spacing={3} mb={3}>
        <FormControl><FormLabel fontSize="xs">Fecha del pago</FormLabel><Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
        <FormControl><FormLabel fontSize="xs">Método</FormLabel>
          <Select value={method} onChange={(e) => setMethod(e.target.value)} bg={bg} borderRadius="10px">
            <option value="transferencia">Transferencia</option><option value="efectivo">Efectivo</option><option value="datafast">Datafast</option>
          </Select>
        </FormControl>
      </SimpleGrid>
      <FormControl mb={3}><FormLabel fontSize="xs">Nota (opcional)</FormLabel><Input value={note} onChange={(e) => setNote(e.target.value)} bg={bg} borderRadius="10px" /></FormControl>
      <Checkbox isChecked={asEgreso} onChange={(e) => setAsEgreso(e.target.checked)} colorScheme="teal">
        <Text fontSize="sm">Registrar también como egreso de caja (sale del cierre del día)</Text>
      </Checkbox>
    </Shell>
  );
};

/* ---------------- Estado de cuenta ---------------- */
export const StatementModal = ({ isOpen, onClose, supplier, lines, payments, patientsBySale, items = [], movements = [], reservedByItem = {} }) => {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => { if (isOpen) { setFrom(""); setTo(""); } }, [isOpen]);
  const inRange = (iso) => {
    if (!iso) return false;
    const d = String(iso).slice(0, 10);
    return (!from || d >= from) && (!to || d <= to);
  };
  const myLines = lines.filter((l) => l.supplier_id === supplier?.id && inRange(l.picked_up_at));
  const myPays = payments.filter((p) => p.supplier_id === supplier?.id && inRange(p.paid_at));
  const owed = myLines.reduce((s, l) => s + Number(l.unit_cost), 0);
  const paid = myPays.reduce((s, p) => s + Number(p.amount), 0);
  const pendingAll = lines.filter((l) => l.supplier_id === supplier?.id && l.status === "pending").reduce((s, l) => s + Number(l.unit_cost), 0);

  // Inventario consignado de este proveedor (a la fecha, no depende del periodo)
  const stockRows = items.filter((i) => i.supplier_id === supplier?.id).map((i) => {
    const mv = movements.filter((m) => m.inventario_id === i.id);
    return {
      brand: i.brand,
      received: mv.filter((m) => m.type === "recepcion").reduce((t, m) => t + Number(m.quantity), 0),
      picked: lines.filter((l) => l.inventario_id === i.id).length,
      reserved: reservedByItem[i.id] || 0,
      returned: mv.filter((m) => m.type === "devolucion").reduce((t, m) => t + Number(m.quantity), 0),
      stock: Number(i.quantity) || 0,
      cost: i.cost_price,
    };
  });
  const periodMovements = movements.filter((m) => m.supplier_id === supplier?.id && inRange(m.created_at));

  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const pdf = async () => {
    setBusy(true);
    let businessName = "";
    try {
      if (user?.tenant_id) {
        const { data } = await supabase.from("tenants").select("name").eq("id", user.tenant_id).maybeSingle();
        businessName = data?.name || "";
      }
    } catch (_) { /* opcional */ }
    try {
      generateStatementPDF({
        supplier, lines: myLines, payments: myPays, patientsBySale, from, to,
        pendingTotal: pendingAll, stockRows, movements: periodMovements, businessName, issuedBy: userLabel(user),
      });
    } finally { setBusy(false); }
  };

  return (
    <Shell isOpen={isOpen} onClose={onClose} size="xl" title={`Estado de cuenta · ${supplier?.name || ""}`}
      footer={<><Button variant="ghost" size="sm" onClick={onClose}>Cerrar</Button><PrimaryBtn leftIcon={<Download size={14} />} onClick={pdf} isLoading={busy}>Descargar PDF</PrimaryBtn></>}>
      <HStack spacing={3} mb={4}>
        <FormControl><FormLabel fontSize="xs">Desde</FormLabel><Input type="date" size="sm" value={from} onChange={(e) => setFrom(e.target.value)} borderRadius="10px" /></FormControl>
        <FormControl><FormLabel fontSize="xs">Hasta</FormLabel><Input type="date" size="sm" value={to} onChange={(e) => setTo(e.target.value)} borderRadius="10px" /></FormControl>
      </HStack>
      <SimpleGrid columns={3} spacing={3} mb={4}>
        <Box p={3} borderRadius="12px" borderWidth="1px"><Text fontSize="xs" color="gray.500">Vendido en el periodo</Text><Text fontWeight="bold">{money(owed)}</Text></Box>
        <Box p={3} borderRadius="12px" borderWidth="1px"><Text fontSize="xs" color="gray.500">Pagado en el periodo</Text><Text fontWeight="bold" color={ACCENT}>{money(paid)}</Text></Box>
        <Box p={3} borderRadius="12px" borderWidth="1px"><Text fontSize="xs" color="gray.500">Saldo por pagar (total)</Text><Text fontWeight="bold" color="orange.400">{money(pendingAll)}</Text></Box>
      </SimpleGrid>
      <Text fontSize="xs" fontWeight="bold" mb={1}>Armazones vendidos y retirados</Text>
      <Table size="sm" mb={4}>
        <Thead><Tr><Th>Fecha</Th><Th>Armazón</Th><Th>Cliente</Th><Th>Estado</Th><Th isNumeric>Costo</Th></Tr></Thead>
        <Tbody>
          {myLines.length === 0 ? <Tr><Td colSpan={5} textAlign="center" color="gray.500">Sin movimientos en este periodo.</Td></Tr> : myLines.map((l) => (
            <Tr key={l.id}><Td>{fmtDate(l.picked_up_at)}</Td><Td>{l.brand}</Td><Td>{patientsBySale[l.sale_id] || `#${l.sale_id}`}</Td>
              <Td><Badge colorScheme={l.status === "paid" ? "green" : "orange"} borderRadius="full">{l.status === "paid" ? "Pagado" : "Por pagar"}</Badge></Td><Td isNumeric>{money(l.unit_cost)}</Td></Tr>
          ))}
        </Tbody>
      </Table>
      <Text fontSize="xs" fontWeight="bold" mb={1}>Pagos realizados</Text>
      <Table size="sm">
        <Thead><Tr><Th>Fecha</Th><Th>Método</Th><Th>Nota</Th><Th isNumeric>Monto</Th></Tr></Thead>
        <Tbody>
          {myPays.length === 0 ? <Tr><Td colSpan={4} textAlign="center" color="gray.500">Sin pagos en este periodo.</Td></Tr> : myPays.map((p) => (
            <Tr key={p.id}><Td>{fmtDate(`${p.paid_at}T12:00:00`)}</Td><Td textTransform="capitalize">{p.method || "—"}</Td><Td>{p.note || "—"}</Td><Td isNumeric>{money(p.amount)}</Td></Tr>
          ))}
        </Tbody>
      </Table>
    </Shell>
  );
};
