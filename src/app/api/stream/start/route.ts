// src/app/api/stream/start/route.ts
import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    await request.json();

    // Streaming itself must be started by the backend. Never put the Icecast
    // source password in this file or in the response.
    return NextResponse.json({ 
      success: true, 
      message: 'Stream started'
    });
  } catch (error) {
    return NextResponse.json({ 
      success: false, 
      error: String(error) 
    }, { status: 500 });
  }
}