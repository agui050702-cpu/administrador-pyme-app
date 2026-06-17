import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const prisma = new PrismaClient();

export const register = async (req: any, res:any) => {
    try{
        const{email, password, name, company} = req.body;
        //Verificar si usuario existe
        const existingUser = await prisma.user.findUnique({
            where: {email}
        });

        if(existingUser){
            return res.status(400).json({error: "El email ya existe"});
        }

        //Encriptar contraseña
        const hashedPassword = await bcrypt.hash(password, 10);

        //Crear usuario
        const user = await prisma.user.create({
            data: {
                email,
                password: hashedPassword,
                name,
                company
            }
        })

        //Crear token JWT
        const token = jwt.sign(
            {userId: user.id, email:user.email},
            process.env.JWT_SECRET || "secret",
            {expiresIn: "7d"}
        );

        res.json({
            message: "Usuario registrado correctamente",
            user: {id: user.id, email, name},
            token
        });
    } catch (error: any) {
  console.error('ERROR EN REGISTRO:', error.message);
  console.error('DETALLES:', error);
  res.status(500).json({ error: 'Error en registro', details: error.message });
    }
};

export const login = async (req: any, res: any) => {
    console.log("Entro al login");
    try{
        const {email, password} = req.body;
        //Buscar usuario
        const user = await prisma.user.findUnique({
            where: { email },
            select: {
                id: true,
                email: true,
                name: true,
                password: true
            }
        });

        if(!user){
            return res.status(400).json({error: "Credenciales inválidas"});
        }

        //Verificar contraseña
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if(!isPasswordValid){
            return res.status(401).json({ error: "Credenciales inválidas"});
        }

        //Crear token JWT
        const token = jwt.sign(
            {userId: user.id, email:user.email},
            process.env.JWT_SECRET || "secret",
            {expiresIn: "7d"}
        );

        res.json({
            message: "Login exitoso",
            user: {
                id: user.id,
                email: user.email,
                name: user.name
            },
            token
        });
    }catch (error){
        console.error(error);
        res.status(500).json({error: "Error en login"});
    }
}