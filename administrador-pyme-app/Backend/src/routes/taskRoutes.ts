import express from "express";
import {
    createTask,
    getTasks,
    getTaskById,
    updateTask,
    deleteTask,
}from "../controllers/taskController";
import { authMiddleware } from "../middleware/authMiddleware";

const router = express.Router();

//Todas las rutas de tareas requieren autenticación
router.use(authMiddleware);

router.post("/", createTask); //Crear tarea
router.get("/", getTasks); //Obtener todas las tareas
router.get("/:id", getTaskById); //Obtener una tarea específica
router.put("/:id", updateTask); //Actualizar
router.delete("/:id", deleteTask); //Eliminar tarea

export default router;