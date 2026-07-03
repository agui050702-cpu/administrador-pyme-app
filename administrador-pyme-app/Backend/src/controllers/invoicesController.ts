import { Response} from "express";
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import prisma from '../config/prisma';

interface InvoiceItemInput {
    concept: string;
    quantity: number;
    unitPrice: number;
    tax: number;
}

const round2 = (value: number) => Math.round(value * 100)/100;

const calculateTotals = (items: InvoiceItemInput[]) => {
    let subtotal = 0;
    let taxAmount = 0;

    const itemsWithAmount = items.map((item) => {
        const amount = round2(item.quantity * item.unitPrice);
        const itemTax = round2(amount * (item.tax / 100));
        
        subtotal += amount;
        taxAmount += itemTax;

        return {
            concept: item.concept.trim(),
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            tax: item.tax,
            amount,
        };
    });

    subtotal = round2(subtotal);
    taxAmount = round2(taxAmount);
    const total = round2(subtotal + taxAmount);

    return { itemsWithAmount, subtotal, taxAmount, total };
};

const validateItems = (items: any): items is InvoiceItemInput[] => {
    if(!Array.isArray(items) || items.length === 0) return false;

    return items.every((item) => 
        typeof item.concept === "string" && item.concept.trim().length > 0 &&
        typeof item.quantity === "number" && item.quantity > 0 &&
        typeof item.unitPrice === "number" && item.unitPrice > 0 &&
        typeof item.tax === "number" && item.tax >= 0
    );
};

const generateInvoiceNumber = async (
    tx: any,
    userId: number,
    year: number
) => {
    const startOfYear = new Date (`${year}-01-01T00:00:00.000Z`);
    const endOfYear = new Date (`${year + 1}-01-01T00:00:00.000Z`);

    const count = await tx.invoice.count({
        where: {
            userId,
            invoiceDate: {
                gte: startOfYear,
                lt: endOfYear,
            },
        },
    });

    const nextNumber = count + 1;
    const padded = String(nextNumber).padStart(4, "0");

    return `FAC-${year}-${padded}`; 
};

export const  createInvoice = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;
        const { clientId, dueDate , items } = req.body;

        if (userId === undefined){
            return res.status(401).json({ error: "No autorizado."});
        }

        if(!clientId){
            return res.status(400).json({ error: "El cliente (clientId) es obligatorio."});
        }

        if(!validateItems(items)){
            return res.status(400).json({
                error: "Debes incluir al menos un item válido (concept, quantity, unitPrice, tax)."
            });
        }

        const client = await prisma.client.findFirst({
            where: { id: clientId, userId },
        });

        if(!client){
            return res.status(404).json({ error: "Cliente no encontrado." });
        }

        const { itemsWithAmount, subtotal, taxAmount, total } = calculateTotals(items);

        const invoiceDate = new Date();
        const year = invoiceDate.getFullYear();

        const newInvoice = await prisma.$transaction(async (tx) => {
            const invoiceNumber = await generateInvoiceNumber(tx, userId, year);

            return tx.invoice.create({
                data: {
                    invoiceNumber,
                    invoiceDate,
                    dueDate: dueDate ? new Date(dueDate) : null,
                    status: "DRAFT",
                    subtotal,
                    taxAmount,
                    total,
                    haciendaSent: false,
                    clientId,
                    userId,
                    item: {
                        create: itemsWithAmount,
                    },
                },
                include: { item: true, client: true},
            });
        });

        return res.status(201).json(newInvoice);
    }catch (error){
       console.error('Error al crear la factura:', error);
       return res.status(500).json({ error:"Error al crear la factura.", details: String(error) });
    }
};

export const getInvoices = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;

        if(userId === undefined){
            return res.status(401).json({ error: "No autorizado." });
        }

        const invoices = await prisma.invoice.findMany({
            where: { userId },
            include: { client: true, item: true },
            orderBy: { invoiceDate: "desc" },
        });

        return res.status(200).json({ invoices });
    }catch(error){
        return res.status(500).json({ error: "Error al obtener las facturas."});
    }
};

export const getInvoiceById = async(req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;
        const id = req.params.id as string;

        if(userId === undefined){
            return res.status(401).json({ error: "No autorizado."});
        }

        const invoice = await prisma.invoice.findFirst({
            where: { id, userId },
            include: { client:true, item:true },
        });

        if(!invoice){
            return res.status(404).json({ error: "Factura no encontrada." });
        }

        return res.status(200).json(invoice);
    }catch(error){
        return res.status(500).json({ error: "Error al obtener la factura."});
    }
};

export const updateInvoice = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;
        const id = req.params.id as string;
        const { clientId, dueDate, items } = req.body;

        if(userId === undefined){
            return res.status(401).json({ error: " No autorizado."});
        }

        const existingInvoice = await prisma.invoice.findFirst({
            where: { id, userId },
        });

        if(!existingInvoice){
            return res.status(404).json({ error: "Factura no encontrada."});
        }

        if(existingInvoice.status !== "DRAFT"){
            return res.status(409).json({
                error: "Solo se pueden editar facturas en estado DRAFT (borrador). Esta factura ya fue emitida."
            });
        }

        if(!clientId){
            return res.status(400).json({ error: "El cliente (clientId) es obligatorio."});
        }

        if(!validateItems(items)){
            return res.status(400).json({
                error: "Debes incluir al menos un item válido (concept, quantity, unitPrice, tax)."
            });
        }

        const client = await prisma.client.findFirst({
            where: { id: clientId, userId },
        });

        if(!client){
            return res.status(404).json({ error: "Cliente no encontrado."});
        }

        const { itemsWithAmount, subtotal, taxAmount, total } = calculateTotals(items);

        const updatedInvoice = await prisma.$transaction(async (tx) => {
            //Borramos los items viejos y creamos los nuevos
            await tx.invoiceItem.deleteMany({where: { invoiceId: id } });

            return tx.invoice.update({
                where: { id },
                data: {
                    clientId,
                    dueDate: dueDate ? new Date(dueDate) : null,
                    subtotal,
                    taxAmount,
                    total,
                    item: {
                        create: itemsWithAmount,
                    },
                },
                include: { item: true, client: true },
            });
        });
        
        return res.status(200).json(updatedInvoice);
    }catch(error){
        return res.status(500).json({ error: "Error al actualizar la factura."});
    }
};

export const deleteInvoice = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;
        const id = req.params.id as string;

        if(userId === undefined){
            return res.status(401).json({ error: "No autorizado."});
        }

        const existingInvoice =await prisma.invoice.findFirst({
            where: { id, userId },
        });

        if(!existingInvoice){
            return res.status(404).json({ error: "Factura no encontrada."});
        }

        if(existingInvoice.status !== "DRAFT"){
            return res.status(409).json({
                error: "Solo se pueden eliminar facturas en estado DRAFT (borrador). Las facturas emitidas deben anularse, no borrarse (requisito VeriFACTU)."
            });
        }

        await prisma.invoice.delete({ where: { id } });

        return res.status(200).json({ error: "Factura eliminada correctamente." });
    }catch(error){
        return res.status(500).json({ error: "Error al eliminar la factura." });
    }
};