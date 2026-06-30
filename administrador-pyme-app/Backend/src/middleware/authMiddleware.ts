import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthenticatedRequest extends Request {
    user?: {
        id: number;
    };
}

export const authMiddleware = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try{
        const token = req.headers.authorization?.split(" ")[1];

        if(!token){
            return res.status(401).json({error: "Token no proporcionado"});
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET || "secret");
        req.user = { id: (decoded as any).userId };
        next();

    }catch (error){
        res.status(401).json({error: "Token inválido"});
    }

}