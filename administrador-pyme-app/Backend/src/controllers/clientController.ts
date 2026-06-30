import { Response } from "express";
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import prisma from "../config/prisma";

const DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

const DNI_REGEXP = /^[0-9]{8}[A-Z]$/;
const NIE_REGEXP = /^[XYZ][0-9]{7}[A-Z]$/;
const CIF_REGEXP = /^[ABCDEFGHJKLMNPQRSUVW][0-9]{7}[0-9A-J]$/;

const normalizeTaxId = (taxId: string) => {
    return taxId.trim().toUpperCase().replace(/[\s-]/g, '');
};

const isValidDni = (taxId: string) => {
    if(!DNI_REGEXP.test(taxId)) return false;

    const number = Number(taxId.slice(0, 8));
    const letter = taxId[8];

    return DNI_LETTERS[number % 23] === letter;
};

const isValidNie = (taxId: string) => {
    if(!NIE_REGEXP.test(taxId)) return false;

    const niePrefixMap: Record<string, string> = {
        X: '0',
        Y: '1',
        Z: '2',
    };

    const normalizedDni = niePrefixMap[taxId[0]] + taxId.slice(1);

    return isValidDni(normalizedDni);
};

const isValidCif = (taxId: string) => {
    if(!CIF_REGEXP.test(taxId)) return false;

    const firstLetter = taxId[0];
    const digits = taxId.slice(1, 8);
    const control = taxId[8];

    let evenSum = 0;
    let oddSum = 0;

    for(let i = 0; i < digits.length; i++){
        const digit = Number(digits[i]);

        if((i + 1) % 2 === 0){
            evenSum += digit;
        }else{
            const doubled = digit * 2;
            oddSum += Math.floor(doubled / 10) + (doubled % 10);
        }
    }

    const total = evenSum + oddSum;
    const controlDigit = (10-(total % 10)) % 10;
    const controlLetter = 'JABCDEFGHI'[controlDigit];

    const mustBeLetter = /^[KPQS]$/.test(firstLetter);
    const mustBeDigit = /^[ABEH]$/.test(firstLetter);

    if(mustBeLetter){
        return control === controlLetter;
    }

    if(mustBeDigit){
        return control === String(controlDigit);
    }

    return control === String(controlDigit) || control === controlLetter;
};

const isValidSpanishTaxId = (taxId: string) => {
    return isValidDni(taxId) || isValidNie(taxId) || isValidCif(taxId);
};

export const createClient = async(req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;
        const { name, email, taxId, phone, address } = req.body;

        if(userId === undefined){
            return res.status(401).json({ error: "No autorizado."});
        }

        if(!name || !taxId){
            return res.status(400).json({ error: "El nombre y el DNI/CIF son obligatorios."});
        }

        const nif = normalizeTaxId(taxId);

        if (!isValidSpanishTaxId(nif)){
            return res.status(400).json({ error: "Formato de DNI/CIF inválido en España."});
        }

        const existingClient = await prisma.client.findFirst({
            where: {
                userId,
                nif,
            },
        });

        if(existingClient){
            return res.status(409).json({error: "Ya existe un cliente con ese DNI/CIF."});
        }

        const newClient = await prisma.client.create({
            data: {
                name: name.trim(),
                email: email?.trim() || null,
                nif,
                phone: phone?.trim() || null,
                address: address?.trim() || null,
                userId,
            },
        });

        return res.status(201).json(newClient);
    }catch (error){
        return res.status(500).json({ error: "Error interno al registrar el cliente."});
    }
};

export const getClients = async (req: AuthenticatedRequest, res:Response) => {
    try{
        const userId = req.user?.id;

        if(userId === undefined){
            return res.status(401).json({error: "No autorizado."});
        }

        const clients = await prisma.client.findMany({
            where: { userId },
            orderBy: { name: "asc" },
        });

        return res.status(200).json(clients);
    }catch (error){
        return res.status(500).json({error: "Error al obtener los clientes."});
    }
};

export const getClientsById = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;
        const id = req.params.id as string;

        if(userId === undefined){
            return res.status(401).json({error: "No autorizado."});
        }

        const client = await prisma.client.findFirst({
            where: {
                id,
                userId,
            },
        });

        if(!client){
            return res.status(404).json({error: "Cliente no encontrado."});
        }

        return res.status(200).json(client);
    }catch(error){
        return res.status(500).json({error: "Error al obtener el cliente."});
    }
};

export const updateClient = async (req: AuthenticatedRequest, res: Response) => {
    try{
        const userId = req.user?.id;
        const id = req.params.id as string;
        const { name, email, taxId, phone, address } = req.body;

        if(userId === undefined){
            return res.status(401).json({error: "No autorizado."});
        }

        if(!name || !taxId){
            return res.status(400).json({error: "El nombre y el DNI/CIF son obligatorios."});
        }

        const nif = normalizeTaxId(taxId);

        if(!isValidSpanishTaxId(nif)){
            return res.status(400).json({error: "Formato de DNI/CIF inválido en España."});
        }

        const existingClient = await prisma.client.findFirst({
            where:{
                id,
                userId,
            },
        });

        if(!existingClient){
            return res.status(404).json({error: "Cliente no encontrado."});
        }

        const duplicatedClient = await prisma.client.findFirst({
            where:{
                userId,
                nif,
                NOT: { id },
            },
        });

        if(duplicatedClient){
            return res.status(409).json({error: "Ya existe otro cliente con ese DNI/CIF."});
        }

        const updatedClient = await prisma.client.update({
            where: { id },
            data: {
                name: name.trim(),
                email: email?.trim() || null,
                nif,
                phone: phone?.trim() || null,
                address: address?.trim() || null,
            },
        });

        return res.status(200).json(updatedClient);
    }catch(error){
        return res.status(500).json({error: "Error al actualizar el cliente."});
    }
};

export const deleteClient = async(req: AuthenticatedRequest, res:Response) => {
    try{
        const userId = req.user?.id;
        const id = req.params.id as string;

        if(userId === undefined){
            return res.status(401).json({error: "No autorizado."})
        }

        const existingClient = await prisma.client.findFirst({
            where: {
                id,
                userId,
            },
        });

        if (!existingClient){
            return res.status(404).json({error: "Cliente no encontrado."})
        }

        await prisma.client.delete({
            where: { id },
        });

        return res.status(200).json({message: "Cliente eliminado correctamente."})
    }catch(error){
        return res.status(500).json({error: "Error al eliminar el cliente."})
    }
};
