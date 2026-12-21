import { NextResponse } from "next/server";

export const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ success: false, message: message, error: { code, message } }, { status });

export const success = (status: number, message: string, data : object, pagination?: object) => 
    NextResponse.json({ success: true, message: message, data : data, pagination: pagination }, {status: status})