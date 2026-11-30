#pragma once
#define NULL 0

struct timeval
{
    long tv_sec;
    long tv_usec;
};

int gettimeofday(struct timeval* tv, void* tz);
