import { Router } from "express";
import { authMiddleware } from "../middleware/authMiddleware";
import {
    createClient,
    getClients,
    getClientsById,
    updateClient,
    deleteClient
} from "../controllers/clientController";

const router = Router();

//Todas las rutas requieren autenticación
router.use(authMiddleware);

//CRUD Clientes
router.post("/", createClient);
router.get("/", getClients);
router.get("/:id", getClientsById);
router.put("/:id", updateClient);
router.delete("/:id", deleteClient);

export default router;