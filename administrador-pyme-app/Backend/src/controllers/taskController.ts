import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Crear tarea

export const createTask = async (req: Request, res: Response) => {
    try{
        const {title, description, priority, dueDate} = req.body;
        const userId = (req as any).user.id;

        if(!title){
            return res.status(400).json({error: "El títullo es obligatorio"});
        }

        const task = await prisma.task.create({
            data: {
                title,
                description,
                priority: priority || "MEDIUM",
                dueDate: dueDate? new Date(dueDate) : null,
                status: "PENDING",
                userId,
            },
        })
        
        res.status(201).json({
            message: "Tarea creada exitosamente",
            task,
        });
    }catch(error){
        console.error("Error al crear tarea:", error);
        res.status(500).json({error: "Error al crear la tarea"});
    }
};

//Obtener todas las tareas del usuario
export const getTasks = async (req: Request, res: Response) => {
    try{
        const userId = (req as any).user.id;

        const tasks = await prisma.task.findMany({
            where: { userId },
            orderBy: {createdAt: "desc" },
        });

        res.json({
            total: tasks.length,
            tasks,
        });
    }catch (error){
        console.error("Error al obtener tareas:", error);
        res.status(500).json({error: "Error al obtener las tareas"});
    }
};

//Obtener tarea específica
export const getTaskById = async (req: Request, res: Response) => {
    try{
        const  id  = req.params.id as  string;
        const userId = (req as any).user.id;

        const task = await prisma.task.findFirst({
            where: { id, userId }, //Asegurar que solo ve sus propias tareas
        });

        if(!task){
            return res.status(404).json({ error: "tarea no encontrada" });
        }

        res.json(task);
    }catch (error){
        console.error("Error al obtener tarea:", error);
        res.status(500).json({ error:" Error al obtener tarea" });
    }
};

//Actualizar tarea
export const updateTask = async (req: Request, res: Response) =>  {
    try{
        const id = req.params.id as string;
        const { title, description, priority, status, dueDate } = req.body;
        const userId = (req as any ).user.id;

        const task = await prisma.task.findFirst({
            where: { id, userId },
        });

        if(!task){
            return res.status(404).json({ error: "Tarea no encontrada" });
        }

        const updateTask = await prisma.task.update({
            where: { id },
            data: {
                title: title || task.title,
                description: description || task.description,
                priority: priority || task.priority,
                status: status || task.status,
                dueDate: dueDate ? new Date(dueDate) : task.dueDate,
            },
        });

        res.json({
            message: "Tarea actualizada correctamente",
            task: updateTask,
        });
    }catch (error){
        console.error("Error al actualizar tarea:", error);
        res.status(500).json({ error: "Error al actualizar la tarea" });
    }
};

//Eliminar tarea
export const deleteTask = async (req: Request, res: Response) => {
    try{
        const id = req.params.id as string;
        const userId = (req as any ).user.id;

        //Verificar que la tarea le pertenece
        const task = await prisma.task.findFirst({
            where: { id, userId },
        });

        if(!task){
            return res.status(404).json({error: "Tarea no encontrada"});
        }

        await prisma.task.delete({
            where: { id },
        });

        res.json({
            message: "Tarea eliminada exitosamente",
            id,
        });
    }catch (error){
        console.error("Error al eliminar tarea:", error),
        res.status(500).json({error: "Error al eliminar tarea" });
    }
};